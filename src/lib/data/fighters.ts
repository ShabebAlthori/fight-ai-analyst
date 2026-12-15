import 'server-only';
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { normalizeName } from '../text';
import { latestSnapshot } from './rankings';
import { sortFights } from './events';

export interface FighterFilters {
  q?: string;
  division?: string;
  ranked?: boolean;
  upcoming?: boolean;
  sort?: 'name' | 'recent';
  page?: number;
  pageSize?: number;
}

export async function listFighters(f: FighterFilters) {
  const db = await getDb();
  const pageSize = f.pageSize ?? 36;
  const page = Math.max(1, f.page ?? 1);
  const conds: SQL[] = [];
  if (f.q && f.q.trim().length >= 2) conds.push(ilike(s.fighters.searchName, `%${normalizeName(f.q)}%`));
  if (f.division) conds.push(eq(s.fighters.weightDivisionId, f.division));
  if (f.ranked) {
    const snap = await latestSnapshot();
    conds.push(sql`${s.fighters.id} in (select fighter_id from rankings where snapshot_id = ${snap?.id ?? -1} and fighter_id is not null)`);
  }
  if (f.upcoming) {
    conds.push(sql`${s.fighters.id} in (
      select unnest(array[b.fighter_a_id, b.fighter_b_id]) from fights b join events e on e.id = b.event_id
      where b.status = 'scheduled' and e.starts_at > now() - interval '12 hours')`);
  }
  const where = conds.length ? and(...conds) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(s.fighters).where(where);
  const lastFight = sql<string>`(select max(e.starts_at) from fights b join events e on e.id = b.event_id where b.fighter_a_id = ${s.fighters.id} or b.fighter_b_id = ${s.fighters.id})`;
  const rows = await db
    .select({
      id: s.fighters.id,
      slug: s.fighters.slug,
      fullName: s.fighters.fullName,
      nickname: s.fighters.nickname,
      headshotUrl: s.fighters.headshotUrl,
      flagUrl: s.fighters.flagUrl,
      country: s.fighters.country,
      countryCode: s.fighters.countryCode,
      weightDivisionId: s.fighters.weightDivisionId,
      wins: s.fighterRecords.wins,
      losses: s.fighterRecords.losses,
      draws: s.fighterRecords.draws,
      lastFight,
    })
    .from(s.fighters)
    .leftJoin(s.fighterRecords, eq(s.fighterRecords.fighterId, s.fighters.id))
    .where(where)
    .orderBy(...(f.sort === 'name' ? [asc(s.fighters.fullName)] : [sql`${lastFight} desc nulls last`, asc(s.fighters.fullName)]))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total, page, pageSize };
}

export async function getFighterBySlug(slug: string) {
  const db = await getDb();
  return db.query.fighters.findFirst({
    where: eq(s.fighters.slug, slug),
    with: { record: true, stats: true },
  });
}

export async function getFighterById(id: number) {
  const db = await getDb();
  return db.query.fighters.findFirst({ where: eq(s.fighters.id, id), with: { record: true, stats: true } });
}

export type FighterFull = NonNullable<Awaited<ReturnType<typeof getFighterById>>>;

export async function fighterHistory(fighterId: number) {
  const db = await getDb();
  return db.query.fighterHistory.findMany({
    where: eq(s.fighterHistory.fighterId, fighterId),
    orderBy: desc(s.fighterHistory.date),
  });
}

/** UFC bouts we hold in the database for this fighter (with results), newest first. */
export async function fighterBouts(fighterId: number, limit = 40) {
  const db = await getDb();
  const rows = await db.query.fights.findMany({
    where: or(eq(s.fights.fighterAId, fighterId), eq(s.fights.fighterBId, fighterId)),
    with: {
      event: { columns: { id: true, name: true, slug: true, startsAt: true, status: true } },
      fighterA: { columns: { id: true, slug: true, fullName: true, headshotUrl: true, flagUrl: true, nickname: true, country: true, countryCode: true } },
      fighterB: { columns: { id: true, slug: true, fullName: true, headshotUrl: true, flagUrl: true, nickname: true, country: true, countryCode: true } },
      result: true,
    },
    limit: 200,
  });
  return rows.sort((a, b) => b.event.startsAt.getTime() - a.event.startsAt.getTime()).slice(0, limit);
}

export async function upcomingBoutsFor(fighterId: number) {
  const rows = await fighterBouts(fighterId, 200);
  return sortFights(rows.filter((r) => r.status === 'scheduled' && r.event.startsAt.getTime() > Date.now() - 12 * 3600e3)).sort(
    (a, b) => a.event.startsAt.getTime() - b.event.startsAt.getTime(),
  );
}

export async function videosForFighter(fighterId: number, limit = 8) {
  const db = await getDb();
  return db
    .select({ v: s.videos })
    .from(s.videos)
    .innerJoin(s.videoFighters, eq(s.videoFighters.videoId, s.videos.id))
    .where(eq(s.videoFighters.fighterId, fighterId))
    .orderBy(desc(s.videos.publishedAt))
    .limit(limit)
    .then((r) => r.map((x) => x.v));
}

export async function newsForFighter(fighterId: number, limit = 6) {
  const db = await getDb();
  return db
    .select({ n: s.newsArticles })
    .from(s.newsArticles)
    .innerJoin(s.newsFighters, eq(s.newsFighters.articleId, s.newsArticles.id))
    .where(eq(s.newsFighters.fighterId, fighterId))
    .orderBy(desc(s.newsArticles.publishedAt))
    .limit(limit)
    .then((r) => r.map((x) => x.n));
}

/** Fighters most linked to news and videos in the last 14 days. */
export async function trendingFighters(limit = 8) {
  const db = await getDb();
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const res = await db.execute<{ id: number; mentions: number }>(sql`
    select fighter_id as id, count(*)::int as mentions from (
      select nf.fighter_id from news_fighters nf join news_articles n on n.id = nf.article_id where n.published_at > ${since}
      union all
      select vf.fighter_id from video_fighters vf join videos v on v.id = vf.video_id where v.published_at > ${since}
    ) m group by fighter_id order by mentions desc limit ${limit}`);
  const ids = res.rows.map((r) => Number(r.id));
  if (!ids.length) return [];
  const fighters = await db.query.fighters.findMany({ where: inArray(s.fighters.id, ids), with: { record: true } });
  return ids
    .map((id) => {
      const f = fighters.find((x) => x.id === id);
      return f ? { ...f, mentions: Number(res.rows.find((r) => Number(r.id) === id)?.mentions ?? 0) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export async function fightersByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.query.fighters.findMany({ where: inArray(s.fighters.id, ids), with: { record: true } });
  return ids.map((id) => rows.find((r) => r.id === id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
}

export async function quickFighterSearch(q: string, limit = 8) {
  if (q.trim().length < 2) return [];
  const db = await getDb();
  const n = normalizeName(q);
  return db
    .select({
      id: s.fighters.id,
      slug: s.fighters.slug,
      fullName: s.fighters.fullName,
      nickname: s.fighters.nickname,
      headshotUrl: s.fighters.headshotUrl,
      weightDivisionId: s.fighters.weightDivisionId,
      wins: s.fighterRecords.wins,
      losses: s.fighterRecords.losses,
      draws: s.fighterRecords.draws,
    })
    .from(s.fighters)
    .leftJoin(s.fighterRecords, eq(s.fighterRecords.fighterId, s.fighters.id))
    .where(ilike(s.fighters.searchName, `%${n}%`))
    .orderBy(sql`case when ${s.fighters.searchName} like ${n + '%'} then 0 else 1 end`, sql`${s.fighters.profileSyncedAt} is null`, asc(s.fighters.fullName))
    .limit(limit);
}

export async function fighterCount() {
  const db = await getDb();
  const [r] = await db.select({ n: count() }).from(s.fighters);
  return r.n;
}

