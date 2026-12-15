import 'server-only';
import { and, asc, count, desc, eq, gte, ilike, inArray, lt, lte, ne, or, sql } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { normalizeName } from '../text';

export type FighterLite = {
  id: number;
  slug: string;
  fullName: string;
  nickname: string | null;
  headshotUrl: string | null;
  flagUrl: string | null;
  country: string | null;
  countryCode: string | null;
};

export type FightView = Awaited<ReturnType<typeof loadFights>>[number];
export type EventView = NonNullable<Awaited<ReturnType<typeof getEventBySlug>>>;

const fighterCols = {
  id: true,
  slug: true,
  fullName: true,
  nickname: true,
  headshotUrl: true,
  flagUrl: true,
  country: true,
  countryCode: true,
} as const;

async function loadFights(eventIds: number[], withStats = false) {
  if (!eventIds.length) return [];
  const db = await getDb();
  return db.query.fights.findMany({
    where: inArray(s.fights.eventId, eventIds),
    with: {
      fighterA: { columns: fighterCols },
      fighterB: { columns: fighterCols },
      result: true,
      ...(withStats ? { stats: true } : {}),
    },
    orderBy: [asc(s.fights.boutOrder), desc(s.fights.scheduledAt), desc(s.fights.id)],
  });
}

/** Display order: confirmed bout order first; otherwise main event, then latest time slot first. */
export function sortFights<T extends { boutOrder: number | null; isMainEvent: boolean; scheduledAt: Date | null; id: number; status: string }>(fights: T[]) {
  return [...fights].sort((a, b) => {
    const dead = (f: T) => (f.status === 'cancelled' || f.status === 'postponed' ? 1 : 0);
    if (dead(a) !== dead(b)) return dead(a) - dead(b);
    if (a.boutOrder != null && b.boutOrder != null) return a.boutOrder - b.boutOrder;
    if (a.isMainEvent !== b.isMainEvent) return a.isMainEvent ? -1 : 1;
    const t = (b.scheduledAt?.getTime() ?? 0) - (a.scheduledAt?.getTime() ?? 0);
    return t !== 0 ? t : b.id - a.id;
  });
}

export function mainCardStart(fights: { cardSegment: string | null; scheduledAt: Date | null; status: string }[]) {
  const main = fights.filter((f) => f.cardSegment === 'main' && f.scheduledAt && f.status !== 'cancelled');
  if (!main.length) return null;
  return new Date(Math.min(...main.map((f) => f.scheduledAt!.getTime())));
}

async function attachFights<T extends { id: number }>(events: T[], withStats = false) {
  const fights = await loadFights(events.map((e) => e.id), withStats);
  return events.map((e) => ({ ...e, fights: sortFights(fights.filter((f) => f.eventId === e.id)) }));
}

const eventWith = { venue: true } as const;

export async function getLiveEvent() {
  const db = await getDb();
  const ev = await db.query.events.findFirst({
    where: eq(s.events.status, 'live'),
    with: eventWith,
    orderBy: desc(s.events.startsAt),
  });
  return ev ? (await attachFights([ev], true))[0] : null;
}

/** The next event that has not finished (live events count as "next"). */
export async function getNextEvent() {
  const db = await getDb();
  const ev = await db.query.events.findFirst({
    where: and(inArray(s.events.status, ['scheduled', 'live']), gte(s.events.startsAt, new Date(Date.now() - 12 * 3600e3))),
    with: eventWith,
    orderBy: asc(s.events.startsAt),
  });
  return ev ? (await attachFights([ev]))[0] : null;
}

export interface EventFilters {
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

function eventWhere(base: ReturnType<typeof and>, f: EventFilters) {
  const conds = [base];
  if (f.q && f.q.trim().length >= 2) conds.push(ilike(s.events.searchText, `%${normalizeName(f.q)}%`));
  if (f.from) conds.push(gte(s.events.startsAt, new Date(`${f.from}T00:00:00+03:00`)));
  if (f.to) conds.push(lte(s.events.startsAt, new Date(`${f.to}T23:59:59+03:00`)));
  return and(...conds);
}

export async function listUpcomingEvents(f: EventFilters = {}) {
  const db = await getDb();
  const where = eventWhere(
    and(gte(s.events.startsAt, new Date(Date.now() - 12 * 3600e3)), inArray(s.events.status, ['scheduled', 'live', 'postponed'])),
    f,
  );
  const rows = await db.query.events.findMany({ where, with: eventWith, orderBy: asc(s.events.startsAt), limit: f.pageSize ?? 60 });
  return attachFights(rows);
}

export async function listPastEvents(f: EventFilters = {}) {
  const db = await getDb();
  const pageSize = f.pageSize ?? 12;
  const page = Math.max(1, f.page ?? 1);
  const where = eventWhere(and(lt(s.events.startsAt, new Date()), inArray(s.events.status, ['completed', 'cancelled'])), f);
  const [{ total }] = await db.select({ total: count() }).from(s.events).where(where);
  const rows = await db.query.events.findMany({
    where,
    with: eventWith,
    orderBy: desc(s.events.startsAt),
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  return { events: await attachFights(rows), total, page, pageSize };
}

export async function getEventBySlug(slug: string) {
  const db = await getDb();
  const ev = await db.query.events.findFirst({ where: eq(s.events.slug, slug), with: eventWith });
  if (!ev) return null;
  const [withFights] = await attachFights([ev], true);
  const videos = await db.query.videos.findMany({
    where: eq(s.videos.eventId, ev.id),
    orderBy: desc(s.videos.publishedAt),
    limit: 12,
  });
  const news = await db
    .select({
      id: s.newsArticles.id,
      headline: s.newsArticles.headline,
      url: s.newsArticles.url,
      publishedAt: s.newsArticles.publishedAt,
      sourceId: s.newsArticles.sourceId,
      confirmation: s.newsArticles.confirmation,
      category: s.newsArticles.category,
    })
    .from(s.newsArticles)
    .innerJoin(s.newsEvents, eq(s.newsEvents.articleId, s.newsArticles.id))
    .where(eq(s.newsEvents.eventId, ev.id))
    .orderBy(desc(s.newsArticles.publishedAt))
    .limit(8);
  return { ...withFights, videos, news };
}

export async function getEventById(id: number) {
  const db = await getDb();
  const ev = await db.query.events.findFirst({ where: eq(s.events.id, id), with: eventWith });
  return ev ? (await attachFights([ev], true))[0] : null;
}

export async function latestCompletedEvents(limit = 4) {
  const db = await getDb();
  const rows = await db.query.events.findMany({
    where: and(eq(s.events.status, 'completed'), lt(s.events.startsAt, new Date())),
    with: eventWith,
    orderBy: desc(s.events.startsAt),
    limit,
  });
  return attachFights(rows);
}

/** Events in [from, to) for calendar views. */
export async function eventsBetween(from: Date, to: Date) {
  const db = await getDb();
  return db.query.events.findMany({
    where: and(gte(s.events.startsAt, from), lt(s.events.startsAt, to), ne(s.events.status, 'cancelled')),
    with: eventWith,
    orderBy: asc(s.events.startsAt),
  });
}

export async function upcomingForIcs() {
  const db = await getDb();
  const rows = await db.query.events.findMany({
    where: and(gte(s.events.startsAt, new Date(Date.now() - 864e5)), inArray(s.events.status, ['scheduled', 'live', 'postponed'])),
    with: eventWith,
    orderBy: asc(s.events.startsAt),
    limit: 200,
  });
  return attachFights(rows);
}

export async function upcomingFights(limit = 40) {
  const db = await getDb();
  const evs = await db.query.events.findMany({
    where: and(gte(s.events.startsAt, new Date(Date.now() - 6 * 3600e3)), inArray(s.events.status, ['scheduled', 'live'])),
    with: eventWith,
    orderBy: asc(s.events.startsAt),
    limit: 6,
  });
  const withFights = await attachFights(evs);
  return withFights
    .flatMap((e) => e.fights.filter((f) => f.status === 'scheduled').map((f) => ({ ...f, event: e })))
    .slice(0, limit);
}

export async function eventCoverage() {
  const db = await getDb();
  const [r] = await db
    .select({ min: sql<string>`min(${s.events.startsAt})`, max: sql<string>`max(${s.events.startsAt})`, n: count() })
    .from(s.events)
    .where(or(eq(s.events.status, 'completed'), lt(s.events.startsAt, new Date())));
  return r;
}

export async function eventsByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.query.events.findMany({ where: inArray(s.events.id, ids), with: eventWith, orderBy: desc(s.events.startsAt) });
  return attachFights(rows);
}
