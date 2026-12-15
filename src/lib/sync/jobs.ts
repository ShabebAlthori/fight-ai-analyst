/**
 * Synchronization jobs. Each job is logged in sync_logs and updates the freshness markers of
 * its data source. A failing source never causes data to be invented: the previous data stays
 * in place and the UI shows its last successful update time.
 */
import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import type { DB } from '../db/client';
import * as s from '../db/schema';
import { espnProvider } from '../providers/espn/client';
import { wikipediaRankingsProvider } from '../providers/wikipedia/rankings';
import { youtubeProvider } from '../providers/youtube';
import { NEWS_FEEDS, rssNewsProvider } from '../providers/rss-news';
import type { NormalizedNewsArticle, NormalizedVideo } from '../providers/types';
import { classifyConfirmation, classifyNews, classifyVideo } from '../classify';
import { normalizeName } from '../text';
import { saveFighterProfile, upsertEvent, upsertFighterRef, type ChangeEvent } from './upsert';
import { generateNotifications } from './notifications';

export interface JobResult {
  items: number;
  message?: string;
  changes?: ChangeEvent[];
}

export async function withSyncLog(db: DB, sourceId: string, job: string, fn: () => Promise<JobResult>): Promise<JobResult> {
  const [log] = await db.insert(s.syncLogs).values({ sourceId, job, status: 'running' }).returning({ id: s.syncLogs.id });
  await db.update(s.dataSources).set({ lastAttemptAt: new Date() }).where(eq(s.dataSources.id, sourceId));
  try {
    const res = await fn();
    await db
      .update(s.syncLogs)
      .set({ status: res.message?.startsWith('partial') ? 'partial' : 'success', finishedAt: new Date(), itemsUpserted: res.items, message: res.message ?? null })
      .where(eq(s.syncLogs.id, log.id));
    await db.update(s.dataSources).set({ lastSuccessAt: new Date(), lastError: null }).where(eq(s.dataSources.id, sourceId));
    return res;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.update(s.syncLogs).set({ status: 'error', finishedAt: new Date(), message: msg.slice(0, 1000) }).where(eq(s.syncLogs.id, log.id));
    await db.update(s.dataSources).set({ lastError: msg.slice(0, 500) }).where(eq(s.dataSources.id, sourceId));
    throw e;
  }
}

/* ------------------------------ events ------------------------------ */

/** Season listings (all events of the given years, basic detail). */
export async function syncSeasons(db: DB, years: number[]): Promise<JobResult> {
  return withSyncLog(db, 'espn', `seasons:${years.join(',')}`, async () => {
    let items = 0;
    const changes: ChangeEvent[] = [];
    const notes: string[] = [];
    for (const y of years) {
      const { events, report } = await espnProvider.season(y);
      for (const e of events) {
        const r = await upsertEvent(db, e);
        changes.push(...r.changes);
        items++;
      }
      if (report.skipped) notes.push(`${y}: skipped ${report.skipped} malformed items`);
    }
    return { items, changes, message: notes.length ? `partial: ${notes.join('; ')}` : undefined };
  });
}

/** Full cards (segments, order, methods, scorecards, stats) for selected events. */
export async function syncEventCards(db: DB, eventIds: number[], job = 'event-cards'): Promise<JobResult> {
  if (!eventIds.length) return { items: 0 };
  return withSyncLog(db, 'espn', job, async () => {
    const rows = await db.select({ id: s.events.id, externalId: s.events.externalId }).from(s.events).where(inArray(s.events.id, eventIds));
    let items = 0;
    const changes: ChangeEvent[] = [];
    const failures: string[] = [];
    for (const r of rows) {
      try {
        const { event, videos } = await espnProvider.eventCard(r.externalId);
        const res = await upsertEvent(db, event);
        changes.push(...res.changes);
        await saveVideos(db, videos);
        items++;
      } catch (e) {
        failures.push(`${r.externalId}: ${e instanceof Error ? e.message : e}`);
      }
    }
    if (failures.length && !items) throw new Error(failures.join('; '));
    return { items, changes, message: failures.length ? `partial: ${failures.slice(0, 5).join('; ')}` : undefined };
  });
}

/** Upcoming events (next 120 days) and recently finished ones (last 10 days). */
export async function selectActiveEvents(db: DB) {
  const now = Date.now();
  const rows = await db
    .select({ id: s.events.id })
    .from(s.events)
    .where(
      and(
        gte(s.events.startsAt, new Date(now - 10 * 864e5)),
        lte(s.events.startsAt, new Date(now + 120 * 864e5)),
      ),
    )
    .orderBy(asc(s.events.startsAt));
  return rows.map((r) => r.id);
}

/** Events that are live or begin within 3 hours / ended within 9 hours. */
export async function selectLiveWindowEvents(db: DB) {
  const now = Date.now();
  const rows = await db
    .select({ id: s.events.id })
    .from(s.events)
    .where(
      or(
        eq(s.events.status, 'live'),
        and(gte(s.events.startsAt, new Date(now - 9 * 3600e3)), lte(s.events.startsAt, new Date(now + 3 * 3600e3))),
      ),
    );
  return rows.map((r) => r.id);
}

/** Gradually upgrades historical events from season-listing detail to full cards. */
export async function selectBackfillEvents(db: DB, limit: number) {
  const rows = await db
    .select({ id: s.events.id })
    .from(s.events)
    .where(and(eq(s.events.detailLevel, 'basic'), lt(s.events.startsAt, new Date())))
    .orderBy(desc(s.events.startsAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

/* ------------------------------ fighters ------------------------------ */

export async function syncFighterProfile(db: DB, fighterId: number): Promise<void> {
  const f = await db.query.fighters.findFirst({ where: eq(s.fighters.id, fighterId), columns: { externalId: true, source: true } });
  if (!f || f.source !== 'espn') return;
  const [{ profile, videos }, stats] = await Promise.all([
    espnProvider.athlete(f.externalId),
    espnProvider.athleteStats(f.externalId).catch(() => null),
  ]);
  await saveFighterProfile(db, profile, stats);
  await saveVideos(db, videos.slice(0, 6));
}

/** Refreshes stale profiles of fighters on upcoming cards, in rankings, or never synced. */
export async function syncFighterProfiles(db: DB, limit = 40): Promise<JobResult> {
  return withSyncLog(db, 'espn', 'fighter-profiles', async () => {
    const staleBefore = new Date(Date.now() - 3 * 864e5);
    const upcoming = await db.execute<{ id: number }>(sql`
      select distinct f.id, f.profile_synced_at from fighters f
      left join fights b on (b.fighter_a_id = f.id or b.fighter_b_id = f.id)
      left join events e on e.id = b.event_id
      left join rankings r on r.fighter_id = f.id
      where (f.profile_synced_at is null or f.profile_synced_at < ${staleBefore.toISOString()})
        and ((e.starts_at > now() - interval '2 days' and e.starts_at < now() + interval '90 days') or r.id is not null)
      order by f.profile_synced_at nulls first
      limit ${limit}`);
    let items = 0;
    const failures: string[] = [];
    for (const row of upcoming.rows) {
      try {
        await syncFighterProfile(db, Number(row.id));
        items++;
      } catch (e) {
        failures.push(String(row.id) + ': ' + (e instanceof Error ? e.message : e));
      }
    }
    return { items, message: failures.length ? `partial: ${failures.slice(0, 5).join('; ')}` : undefined };
  });
}

/* ------------------------------ rankings ------------------------------ */

async function matchFighterByName(db: DB, name: string): Promise<number | null> {
  const n = normalizeName(name);
  const rows = await db
    .select({ id: s.fighters.id, fullName: s.fighters.fullName, profile: s.fighters.profileSyncedAt })
    .from(s.fighters)
    .where(sql`${s.fighters.searchName} like ${n + '%'}`)
    .limit(5);
  const exact = rows.filter((r) => normalizeName(r.fullName) === n);
  if (exact.length === 1) return exact[0].id;
  if (exact.length > 1) return exact.find((r) => r.profile)?.id ?? exact[0].id;
  return null;
}

export async function syncRankings(db: DB): Promise<JobResult> {
  return withSyncLog(db, 'wikipedia', 'rankings', async () => {
    const snap = await wikipediaRankingsProvider.fetch();
    if (snap.entries.length < 50) throw new Error(`Rankings parse looked incomplete (${snap.entries.length} entries); keeping previous snapshot.`);
    const hash = crypto.createHash('sha256').update(JSON.stringify(snap.entries)).digest('hex');
    const existing = await db.query.rankingSnapshots.findFirst({
      where: and(eq(s.rankingSnapshots.sourceId, 'wikipedia'), eq(s.rankingSnapshots.contentHash, hash)),
    });
    if (existing) return { items: 0, message: 'unchanged' };
    const previous = await db.query.rankingSnapshots.findFirst({
      where: eq(s.rankingSnapshots.sourceId, 'wikipedia'),
      orderBy: desc(s.rankingSnapshots.fetchedAt),
    });
    const prevRanks = new Map<string, number>();
    if (previous) {
      const prev = await db.select().from(s.rankings).where(eq(s.rankings.snapshotId, previous.id));
      for (const p of prev) prevRanks.set(`${p.divisionKey}|${normalizeName(p.fighterName)}`, p.rank);
    }
    const [snapRow] = await db
      .insert(s.rankingSnapshots)
      .values({ sourceId: 'wikipedia', releasedOn: snap.releasedOn, releaseNote: snap.releaseNote, contentHash: hash })
      .returning({ id: s.rankingSnapshots.id });
    for (const e of snap.entries) {
      const fighterId = await matchFighterByName(db, e.fighterName);
      const fromSource =
        e.movement === 'up' && e.movementBy != null
          ? e.rank + e.movementBy
          : e.movement === 'down' && e.movementBy != null
            ? e.rank - e.movementBy
            : e.movement === 'steady'
              ? e.rank
              : null;
      await db
        .insert(s.rankings)
        .values({
          snapshotId: snapRow.id,
          divisionKey: e.divisionKey,
          divisionLabel: e.divisionLabel,
          rank: e.rank,
          isChampion: e.isChampion,
          isInterimChampion: e.isInterimChampion,
          fighterName: e.fighterName,
          fighterId,
          record: e.record,
          movement: e.movement,
          movementBy: e.movementBy,
          previousRank: fromSource ?? prevRanks.get(`${e.divisionKey}|${normalizeName(e.fighterName)}`) ?? null,
          countryName: e.countryName,
        })
        .onConflictDoNothing();
    }
    return { items: snap.entries.length };
  });
}

/** Links ranking rows to fighters once those fighters appear in synced events. */
export async function relinkRankings(db: DB) {
  const rows = await db.select({ id: s.rankings.id, name: s.rankings.fighterName }).from(s.rankings).where(isNull(s.rankings.fighterId));
  for (const r of rows) {
    const id = await matchFighterByName(db, r.name);
    if (id) await db.update(s.rankings).set({ fighterId: id }).where(eq(s.rankings.id, r.id));
  }
}

/* ------------------------------ videos ------------------------------ */

let nameCache: { at: number; rows: { id: number; norm: string }[] } | null = null;

async function linkByNames(db: DB, text: string) {
  // Link media to fighters whose full name appears in the text (≥ 2 words to avoid false hits).
  const norm = ` ${normalizeName(text)} `;
  if (!nameCache || Date.now() - nameCache.at > 5 * 60e3) {
    const candidates = await db.execute<{ id: number; full_name: string }>(sql`
    select f.id, f.full_name from fighters f
    where f.id in (
      select fighter_a_id from fights b join events e on e.id = b.event_id where e.starts_at > now() - interval '400 days'
      union select fighter_b_id from fights b join events e on e.id = b.event_id where e.starts_at > now() - interval '400 days'
    )`);
    nameCache = {
      at: Date.now(),
      rows: candidates.rows.map((c) => ({ id: Number(c.id), norm: normalizeName(c.full_name) })).filter((c) => c.norm.includes(' ')),
    };
  }
  return nameCache.rows.filter((c) => norm.includes(` ${c.norm} `)).map((c) => c.id);
}

async function linkEventByText(db: DB, text: string): Promise<number | null> {
  const m = text.match(/\bufc\s*(\d{3})\b/i);
  if (!m) return null;
  const rows = await db
    .select({ id: s.events.id })
    .from(s.events)
    .where(sql`${s.events.name} ilike ${`UFC ${m[1]}:%`}`)
    .limit(1);
  return rows[0]?.id ?? null;
}

export async function saveVideos(db: DB, list: NormalizedVideo[]) {
  let n = 0;
  for (const v of list) {
    let eventId: number | null = null;
    if (v.eventExternalId) {
      const ev = await db.query.events.findFirst({ where: eq(s.events.externalId, v.eventExternalId), columns: { id: true } });
      eventId = ev?.id ?? null;
    }
    eventId ??= await linkEventByText(db, v.title);
    const values = {
      sourceId: v.sourceId,
      provider: v.provider,
      externalId: v.externalId,
      title: v.title,
      description: v.description?.slice(0, 2000) ?? null,
      thumbnailUrl: v.thumbnailUrl,
      url: v.url,
      embedUrl: v.embedUrl,
      channelName: v.channelName,
      isOfficial: v.isOfficial,
      category: classifyVideo(v.title, v.description),
      publishedAt: v.publishedAt,
      durationSeconds: v.durationSeconds,
      eventId,
      searchText: normalizeName(`${v.title} ${v.channelName ?? ''}`),
    };
    const [row] = await db
      .insert(s.videos)
      .values(values)
      .onConflictDoUpdate({
        target: [s.videos.provider, s.videos.externalId],
        set: { ...values, eventId: sql`coalesce(excluded.event_id, videos.event_id)`, updatedAt: new Date() },
      })
      .returning({ id: s.videos.id });
    const fighterIds = new Set<number>(await linkByNames(db, v.title));
    if (v.athleteExternalIds?.length) {
      const rows = await db
        .select({ id: s.fighters.id })
        .from(s.fighters)
        .where(and(eq(s.fighters.source, 'espn'), inArray(s.fighters.externalId, v.athleteExternalIds)));
      rows.forEach((r) => fighterIds.add(r.id));
    }
    for (const fid of fighterIds) await db.insert(s.videoFighters).values({ videoId: row.id, fighterId: fid }).onConflictDoNothing();
    n++;
  }
  return n;
}

export async function syncVideos(db: DB, channelIds: string[], apiKey: string): Promise<JobResult> {
  return withSyncLog(db, 'youtube', 'videos', async () => {
    let items = 0;
    for (const id of channelIds) items += await saveVideos(db, await youtubeProvider.fetchChannel(id, apiKey));
    return { items };
  });
}

/* ------------------------------ news ------------------------------ */

async function saveNews(db: DB, list: NormalizedNewsArticle[], sourceIsOfficial: boolean) {
  let n = 0;
  for (const a of list) {
    const values = {
      sourceId: a.sourceId,
      externalId: a.externalId,
      url: a.url,
      headline: a.headline,
      summary: a.summary,
      imageUrl: a.imageUrl,
      author: a.author,
      publishedAt: a.publishedAt,
      category: classifyNews(a.headline, a.summary),
      confirmation: classifyConfirmation(a.headline, a.summary, sourceIsOfficial),
      language: 'en',
      searchText: normalizeName(`${a.headline} ${a.summary ?? ''}`),
    };
    const [row] = await db
      .insert(s.newsArticles)
      .values(values)
      .onConflictDoUpdate({ target: s.newsArticles.url, set: { ...values, updatedAt: new Date() } })
      .returning({ id: s.newsArticles.id });
    const fighterIds = new Set<number>(await linkByNames(db, `${a.headline} ${a.summary ?? ''}`));
    if (a.athleteExternalIds?.length) {
      const rows = await db
        .select({ id: s.fighters.id })
        .from(s.fighters)
        .where(and(eq(s.fighters.source, 'espn'), inArray(s.fighters.externalId, a.athleteExternalIds)));
      rows.forEach((r) => fighterIds.add(r.id));
    }
    for (const fid of fighterIds) await db.insert(s.newsFighters).values({ articleId: row.id, fighterId: fid }).onConflictDoNothing();
    const eventIds = new Set<number>();
    const linked = await linkEventByText(db, a.headline);
    if (linked) eventIds.add(linked);
    if (a.eventExternalIds?.length) {
      const rows = await db.select({ id: s.events.id }).from(s.events).where(inArray(s.events.externalId, a.eventExternalIds));
      rows.forEach((r) => eventIds.add(r.id));
    }
    for (const eid of eventIds) await db.insert(s.newsEvents).values({ articleId: row.id, eventId: eid }).onConflictDoNothing();
    n++;
  }
  return n;
}

export async function syncNews(db: DB): Promise<JobResult[]> {
  const results: JobResult[] = [];
  const run = async (sourceId: string, fn: () => Promise<NormalizedNewsArticle[]>) => {
    try {
      results.push(await withSyncLog(db, sourceId, 'news', async () => ({ items: await saveNews(db, await fn(), false) })));
    } catch {
      /* logged in sync_logs; other sources continue */
    }
  };
  await run('espn-news', () => espnProvider.news(50));
  for (const feed of NEWS_FEEDS) await run(feed.sourceId, () => rssNewsProvider.fetch(feed));
  return results;
}

/* ------------------------------ maintenance ------------------------------ */

/** Marks events whose start passed long ago but still read "scheduled" (source not updated yet). */
export async function staleEventCheck(db: DB) {
  return db
    .select({ id: s.events.id })
    .from(s.events)
    .where(and(eq(s.events.status, 'scheduled'), lt(s.events.startsAt, new Date(Date.now() - 864e5)), ne(s.events.detailLevel, 'none')));
}

export async function runNotifications(db: DB, changes: ChangeEvent[]) {
  return generateNotifications(db, changes);
}

/* ------------------------------ upsert helpers re-export ------------------------------ */
export { upsertFighterRef };
