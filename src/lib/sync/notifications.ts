/**
 * Notification engine. Creates in-app notifications only for users who explicitly opted in
 * to each notification type. Browser notifications are shown client-side, and only after the
 * user granted permission.
 */
import { and, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import type { DB } from '../db/client';
import * as s from '../db/schema';
import type { ChangeEvent } from './upsert';

type Pref = typeof s.userPreferences.$inferSelect;

async function insertNotification(db: DB, userId: string, type: string, dedupeKey: string, params: Record<string, unknown>, href: string | null) {
  await db.insert(s.notifications).values({ userId, type, dedupeKey, params, href }).onConflictDoNothing();
}

async function fightContext(db: DB, fightId: number) {
  const rows = await db.execute<{
    fight_id: number;
    event_id: number;
    event_name: string;
    event_slug: string;
    starts_at: string;
    a_id: number;
    a_name: string;
    b_id: number;
    b_name: string;
    winner_name: string | null;
    method: string | null;
  }>(sql`
    select b.id as fight_id, e.id as event_id, e.name as event_name, e.slug as event_slug, e.starts_at,
      fa.id as a_id, fa.full_name as a_name, fb.id as b_id, fb.full_name as b_name,
      w.full_name as winner_name, r.method
    from fights b join events e on e.id = b.event_id
    left join fighters fa on fa.id = b.fighter_a_id
    left join fighters fb on fb.id = b.fighter_b_id
    left join fight_results r on r.fight_id = b.id
    left join fighters w on w.id = r.winner_id
    where b.id = ${fightId}`);
  return rows.rows[0] ?? null;
}

/** Users interested in a fight: favorites of either fighter, saved event/fight, or watchlist. */
async function interestedUsers(db: DB, ctx: { fight_id: number; event_id: number; a_id: number; b_id: number }, includeSaved: boolean) {
  const fav = await db
    .select({ userId: s.favorites.userId })
    .from(s.favorites)
    .where(
      or(
        and(eq(s.favorites.entityType, 'fighter'), inArray(s.favorites.entityId, [Number(ctx.a_id), Number(ctx.b_id)])),
        includeSaved ? and(eq(s.favorites.entityType, 'event'), eq(s.favorites.entityId, Number(ctx.event_id))) : sql`false`,
        includeSaved ? and(eq(s.favorites.entityType, 'fight'), eq(s.favorites.entityId, Number(ctx.fight_id))) : sql`false`,
      ),
    );
  const wl = includeSaved
    ? await db.select({ userId: s.watchlist.userId }).from(s.watchlist).where(eq(s.watchlist.fightId, Number(ctx.fight_id)))
    : [];
  return [...new Set([...fav, ...wl].map((r) => r.userId))];
}

async function prefsFor(db: DB, userIds: string[]) {
  if (!userIds.length) return new Map<string, Pref>();
  const rows = await db.select().from(s.userPreferences).where(inArray(s.userPreferences.userId, userIds));
  return new Map(rows.map((r) => [r.userId, r]));
}

export async function generateNotifications(db: DB, changes: ChangeEvent[]) {
  let created = 0;
  const recentCutoff = Date.now() - 3 * 864e5;
  for (const c of changes) {
    const ctx = await fightContext(db, c.fightId);
    if (!ctx || new Date(ctx.starts_at).getTime() < recentCutoff) continue; // never flood with backfilled history
    const href = `/events/${ctx.event_slug}`;
    const base = { fighterA: ctx.a_name, fighterB: ctx.b_name, event: ctx.event_name };
    if (c.type === 'fight_added') {
      const users = await interestedUsers(db, ctx, false);
      const prefs = await prefsFor(db, users);
      for (const u of users) {
        if (!prefs.get(u)?.notifyFavoriteFighterBookings) continue;
        await insertNotification(db, u, 'new_fight', `new_fight:${ctx.fight_id}`, base, href);
        created++;
      }
    } else if (c.type === 'fight_cancelled' || c.type === 'fight_postponed') {
      const users = await interestedUsers(db, ctx, true);
      const prefs = await prefsFor(db, users);
      for (const u of users) {
        if (!prefs.get(u)?.notifyCancellations) continue;
        await insertNotification(db, u, c.type === 'fight_cancelled' ? 'cancellation' : 'postponement', `${c.type}:${ctx.fight_id}`, base, href);
        created++;
      }
    } else if (c.type === 'result_added') {
      const users = await interestedUsers(db, ctx, true);
      const prefs = await prefsFor(db, users);
      for (const u of users) {
        if (!prefs.get(u)?.notifyResults) continue;
        await insertNotification(db, u, 'result', `result:${ctx.fight_id}`, { ...base, winner: ctx.winner_name, method: ctx.method }, href);
        created++;
      }
    }
  }
  return created;
}

/** Time-based notifications: event reminders and announcements about favorite fighters. */
export async function generateScheduledNotifications(db: DB) {
  let created = 0;
  const prefs = await db
    .select()
    .from(s.userPreferences)
    .where(or(eq(s.userPreferences.notifyEventReminders, true), eq(s.userPreferences.notifyAnnouncements, true)));
  for (const p of prefs) {
    if (p.notifyEventReminders) {
      const until = new Date(Date.now() + p.reminderLeadHours * 3600e3);
      const rows = await db.execute<{ id: number; name: string; slug: string; starts_at: string }>(sql`
        select distinct e.id, e.name, e.slug, e.starts_at from events e
        where e.starts_at > now() and e.starts_at <= ${until.toISOString()} and e.status = 'scheduled'
          and (
            exists (select 1 from favorites f where f.user_id = ${p.userId} and f.entity_type = 'event' and f.entity_id = e.id)
            or exists (
              select 1 from fights b join favorites f on f.user_id = ${p.userId} and f.entity_type = 'fighter'
                and (f.entity_id = b.fighter_a_id or f.entity_id = b.fighter_b_id)
              where b.event_id = e.id and b.status = 'scheduled')
          )`);
      for (const e of rows.rows) {
        await insertNotification(db, p.userId, 'event_reminder', `reminder:${e.id}`, { event: e.name, startsAt: e.starts_at }, `/events/${e.slug}`);
        created++;
      }
    }
    if (p.notifyAnnouncements) {
      const rows = await db
        .select({ id: s.newsArticles.id, headline: s.newsArticles.headline, url: s.newsArticles.url, source: s.newsArticles.sourceId })
        .from(s.newsArticles)
        .innerJoin(s.newsFighters, eq(s.newsFighters.articleId, s.newsArticles.id))
        .innerJoin(
          s.favorites,
          and(eq(s.favorites.userId, p.userId), eq(s.favorites.entityType, 'fighter'), eq(s.favorites.entityId, s.newsFighters.fighterId)),
        )
        .where(and(gte(s.newsArticles.publishedAt, new Date(Date.now() - 864e5)), lte(s.newsArticles.publishedAt, new Date())));
      for (const a of rows) {
        await insertNotification(db, p.userId, 'announcement', `news:${a.id}`, { headline: a.headline, source: a.source }, a.url);
        created++;
      }
    }
  }
  return created;
}
