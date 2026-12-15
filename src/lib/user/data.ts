import 'server-only';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { getCurrentUser } from './session';

export type EntityType = 'fighter' | 'event' | 'fight';

export interface UserState {
  userId: string | null;
  kind: 'guest' | 'account' | null;
  email: string | null;
  favoriteFighters: Set<number>;
  savedEvents: Set<number>;
  savedFights: Set<number>;
  watchlist: Set<number>;
  favoriteDivisions: string[];
  unread: number;
}

export const EMPTY_STATE: UserState = {
  userId: null,
  kind: null,
  email: null,
  favoriteFighters: new Set(),
  savedEvents: new Set(),
  savedFights: new Set(),
  watchlist: new Set(),
  favoriteDivisions: [],
  unread: 0,
};

export async function getUserState(): Promise<UserState> {
  const user = await getCurrentUser();
  if (!user) return EMPTY_STATE;
  const db = await getDb();
  const [favs, wl, prefs, [unread]] = await Promise.all([
    db.select().from(s.favorites).where(eq(s.favorites.userId, user.id)),
    db.select({ fightId: s.watchlist.fightId }).from(s.watchlist).where(eq(s.watchlist.userId, user.id)),
    db.query.userPreferences.findFirst({ where: eq(s.userPreferences.userId, user.id) }),
    db.select({ n: count() }).from(s.notifications).where(and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt))),
  ]);
  const by = (t: EntityType) => new Set(favs.filter((f) => f.entityType === t).map((f) => f.entityId));
  return {
    userId: user.id,
    kind: user.kind,
    email: user.email,
    favoriteFighters: by('fighter'),
    savedEvents: by('event'),
    savedFights: by('fight'),
    watchlist: new Set(wl.map((w) => w.fightId)),
    favoriteDivisions: prefs?.favoriteDivisions ?? [],
    unread: unread?.n ?? 0,
  };
}

export async function recentlyViewedIds(userId: string, limit = 8) {
  const db = await getDb();
  const rows = await db
    .select({ id: s.recentlyViewed.fighterId })
    .from(s.recentlyViewed)
    .where(eq(s.recentlyViewed.userId, userId))
    .orderBy(desc(s.recentlyViewed.viewedAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

export async function getPreferences(userId: string) {
  const db = await getDb();
  return db.query.userPreferences.findFirst({ where: eq(s.userPreferences.userId, userId) });
}

export async function listNotifications(userId: string, limit = 50) {
  const db = await getDb();
  return db.select().from(s.notifications).where(eq(s.notifications.userId, userId)).orderBy(desc(s.notifications.createdAt)).limit(limit);
}

export async function savedEventsAndFights(userId: string) {
  const db = await getDb();
  const favs = await db.select().from(s.favorites).where(eq(s.favorites.userId, userId)).orderBy(desc(s.favorites.createdAt));
  const eventIds = favs.filter((f) => f.entityType === 'event').map((f) => f.entityId);
  const fightIds = favs.filter((f) => f.entityType === 'fight').map((f) => f.entityId);
  const wl = await db.select({ fightId: s.watchlist.fightId }).from(s.watchlist).where(eq(s.watchlist.userId, userId)).orderBy(desc(s.watchlist.createdAt));
  const allFightIds = [...new Set([...fightIds, ...wl.map((w) => w.fightId)])];
  const events = eventIds.length
    ? await db.query.events.findMany({ where: inArray(s.events.id, eventIds), with: { venue: true }, orderBy: desc(s.events.startsAt) })
    : [];
  const fights = allFightIds.length
    ? await db.query.fights.findMany({
        where: inArray(s.fights.id, allFightIds),
        with: {
          event: { columns: { id: true, name: true, slug: true, startsAt: true } },
          fighterA: { columns: { id: true, slug: true, fullName: true, headshotUrl: true, flagUrl: true, nickname: true, country: true, countryCode: true } },
          fighterB: { columns: { id: true, slug: true, fullName: true, headshotUrl: true, flagUrl: true, nickname: true, country: true, countryCode: true } },
          result: true,
        },
      })
    : [];
  return {
    events,
    savedFights: fights.filter((f) => fightIds.includes(f.id)),
    watchlist: wl.map((w) => fights.find((f) => f.id === w.fightId)).filter((f): f is NonNullable<typeof f> => Boolean(f)),
  };
}
