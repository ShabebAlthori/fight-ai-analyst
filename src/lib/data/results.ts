import 'server-only';
import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { getDb, schema as s } from '../db/client';
import { normalizeName } from '../text';

export const METHOD_FILTERS = ['ko_tko', 'submission', 'decision_unanimous', 'decision_split', 'decision_majority', 'decision', 'draw', 'no_contest', 'dq'] as const;

export interface ResultFilters {
  fighter?: string;
  division?: string;
  event?: string;
  from?: string;
  to?: string;
  method?: string;
  sort?: 'date_desc' | 'date_asc' | 'round_asc' | 'round_desc';
  page?: number;
  pageSize?: number;
}

const fa = alias(s.fighters, 'fa');
const fb = alias(s.fighters, 'fb');

export async function searchResults(f: ResultFilters) {
  const db = await getDb();
  const pageSize = Math.min(100, f.pageSize ?? 25);
  const page = Math.max(1, f.page ?? 1);
  const conds: SQL[] = [eq(s.fights.status, 'completed')];
  if (f.fighter && f.fighter.trim().length >= 2) {
    const q = `%${normalizeName(f.fighter)}%`;
    conds.push(or(ilike(fa.searchName, q), ilike(fb.searchName, q))!);
  }
  if (f.event && f.event.trim().length >= 2) conds.push(ilike(s.events.searchText, `%${normalizeName(f.event)}%`));
  if (f.division) conds.push(eq(s.fights.weightDivisionId, f.division));
  if (f.from) conds.push(gte(s.events.startsAt, new Date(`${f.from}T00:00:00+03:00`)));
  if (f.to) conds.push(lte(s.events.startsAt, new Date(`${f.to}T23:59:59+03:00`)));
  if (f.method && (METHOD_FILTERS as readonly string[]).includes(f.method)) {
    // "Decision" matches every decision type, including unspecified ones.
    if (f.method === 'decision') conds.push(sql`${s.fightResults.method} like 'decision%'`);
    else conds.push(eq(s.fightResults.method, f.method));
  }
  const where = and(...conds);
  const base = db
    .select({ n: count() })
    .from(s.fights)
    .innerJoin(s.fightResults, eq(s.fightResults.fightId, s.fights.id))
    .innerJoin(s.events, eq(s.events.id, s.fights.eventId))
    .leftJoin(fa, eq(fa.id, s.fights.fighterAId))
    .leftJoin(fb, eq(fb.id, s.fights.fighterBId))
    .where(where);
  const [{ n: total }] = await base;

  const order =
    f.sort === 'date_asc'
      ? [asc(s.events.startsAt), asc(s.fights.boutOrder)]
      : f.sort === 'round_asc'
        ? [asc(s.fightResults.round), desc(s.events.startsAt)]
        : f.sort === 'round_desc'
          ? [desc(s.fightResults.round), desc(s.events.startsAt)]
          : [desc(s.events.startsAt), asc(s.fights.boutOrder), desc(s.fights.isMainEvent)];

  const rows = await db
    .select({
      fightId: s.fights.id,
      eventId: s.events.id,
      eventName: s.events.name,
      eventSlug: s.events.slug,
      date: s.events.startsAt,
      division: s.fights.weightDivisionId,
      weightClassLabel: s.fights.weightClassLabel,
      isTitleFight: s.fights.isTitleFight,
      isMainEvent: s.fights.isMainEvent,
      cardSegment: s.fights.cardSegment,
      a: { id: fa.id, slug: fa.slug, fullName: fa.fullName, headshotUrl: fa.headshotUrl, flagUrl: fa.flagUrl },
      b: { id: fb.id, slug: fb.slug, fullName: fb.fullName, headshotUrl: fb.headshotUrl, flagUrl: fb.flagUrl },
      outcome: s.fightResults.outcome,
      winnerId: s.fightResults.winnerId,
      method: s.fightResults.method,
      methodDetail: s.fightResults.methodDetail,
      round: s.fightResults.round,
      time: s.fightResults.time,
      scorecards: s.fightResults.scorecards,
      isOfficial: s.fightResults.isOfficial,
    })
    .from(s.fights)
    .innerJoin(s.fightResults, eq(s.fightResults.fightId, s.fights.id))
    .innerJoin(s.events, eq(s.events.id, s.fights.eventId))
    .leftJoin(fa, eq(fa.id, s.fights.fighterAId))
    .leftJoin(fb, eq(fb.id, s.fights.fighterBId))
    .where(where)
    .orderBy(...order)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const fightIds = rows.map((r) => r.fightId);
  const stats = fightIds.length ? await db.select().from(s.fightStatistics).where(inArray(s.fightStatistics.fightId, fightIds)) : [];
  return {
    total,
    page,
    pageSize,
    rows: rows.map((r) => ({ ...r, stats: stats.filter((st) => st.fightId === r.fightId) })),
  };
}

export type ResultRow = Awaited<ReturnType<typeof searchResults>>['rows'][number];

export async function latestResults(limit = 8) {
  return (await searchResults({ pageSize: limit, sort: 'date_desc' })).rows;
}

/** Previous meetings between two fighters, from our fights table and the fighters' histories. */
export async function headToHead(aId: number, bId: number) {
  const db = await getDb();
  return db
    .select({
      fightId: s.fights.id,
      eventName: s.events.name,
      eventSlug: s.events.slug,
      date: s.events.startsAt,
      winnerId: s.fightResults.winnerId,
      outcome: s.fightResults.outcome,
      method: s.fightResults.method,
      round: s.fightResults.round,
      time: s.fightResults.time,
    })
    .from(s.fights)
    .innerJoin(s.events, eq(s.events.id, s.fights.eventId))
    .innerJoin(s.fightResults, eq(s.fightResults.fightId, s.fights.id))
    .where(
      or(
        and(eq(s.fights.fighterAId, aId), eq(s.fights.fighterBId, bId)),
        and(eq(s.fights.fighterAId, bId), eq(s.fights.fighterBId, aId)),
      ),
    )
    .orderBy(desc(s.events.startsAt));
}
