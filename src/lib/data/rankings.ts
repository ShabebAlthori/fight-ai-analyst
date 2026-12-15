import 'server-only';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { RANKING_KEYS } from '../divisions';

export async function latestSnapshot() {
  const db = await getDb();
  return db.query.rankingSnapshots.findFirst({ orderBy: desc(s.rankingSnapshots.fetchedAt) });
}

export async function getRankings() {
  const db = await getDb();
  const snap = await latestSnapshot();
  if (!snap) return { snapshot: null, divisions: [] as { key: string; entries: RankingRow[] }[] };
  const rows = await db
    .select({
      divisionKey: s.rankings.divisionKey,
      rank: s.rankings.rank,
      isChampion: s.rankings.isChampion,
      isInterimChampion: s.rankings.isInterimChampion,
      fighterName: s.rankings.fighterName,
      record: s.rankings.record,
      movement: s.rankings.movement,
      movementBy: s.rankings.movementBy,
      previousRank: s.rankings.previousRank,
      countryName: s.rankings.countryName,
      fighterId: s.rankings.fighterId,
      slug: s.fighters.slug,
      headshotUrl: s.fighters.headshotUrl,
      flagUrl: s.fighters.flagUrl,
      countryCode: s.fighters.countryCode,
      nickname: s.fighters.nickname,
    })
    .from(s.rankings)
    .leftJoin(s.fighters, eq(s.fighters.id, s.rankings.fighterId))
    .where(eq(s.rankings.snapshotId, snap.id))
    .orderBy(asc(s.rankings.rank), asc(s.rankings.isInterimChampion));
  const divisions = RANKING_KEYS.map((key) => ({ key, entries: rows.filter((r) => r.divisionKey === key) })).filter((d) => d.entries.length);
  return { snapshot: snap, divisions };
}

export type RankingRow = {
  divisionKey: string;
  rank: number;
  isChampion: boolean;
  isInterimChampion: boolean;
  fighterName: string;
  record: string | null;
  movement: string | null;
  movementBy: number | null;
  previousRank: number | null;
  countryName: string | null;
  fighterId: number | null;
  slug: string | null;
  headshotUrl: string | null;
  flagUrl: string | null;
  countryCode: string | null;
  nickname: string | null;
};

export async function getChampions() {
  const { snapshot, divisions } = await getRankings();
  const champions = divisions
    .filter((d) => !d.key.endsWith('p4p'))
    .flatMap((d) => d.entries.filter((e) => e.isChampion));
  return { snapshot, champions };
}

/** Ranking positions for a set of fighters in the latest snapshot. */
export async function rankingsForFighters(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  const snap = await latestSnapshot();
  if (!snap) return [];
  return db
    .select({
      fighterId: s.rankings.fighterId,
      divisionKey: s.rankings.divisionKey,
      rank: s.rankings.rank,
      isChampion: s.rankings.isChampion,
      isInterimChampion: s.rankings.isInterimChampion,
    })
    .from(s.rankings)
    .where(and(eq(s.rankings.snapshotId, snap.id), inArray(s.rankings.fighterId, ids)));
}

export async function rankedFighterIds() {
  const db = await getDb();
  const snap = await latestSnapshot();
  if (!snap) return new Set<number>();
  const rows = await db.select({ id: s.rankings.fighterId }).from(s.rankings).where(eq(s.rankings.snapshotId, snap.id));
  return new Set(rows.map((r) => r.id).filter((x): x is number => x != null));
}

/** Source external ids of every fighter in the latest snapshot (for matching history opponents). */
export async function rankedExternalIds() {
  const db = await getDb();
  const snap = await latestSnapshot();
  if (!snap) return new Set<string>();
  const rows = await db
    .select({ ext: s.fighters.externalId })
    .from(s.rankings)
    .innerJoin(s.fighters, eq(s.fighters.id, s.rankings.fighterId))
    .where(eq(s.rankings.snapshotId, snap.id));
  return new Set(rows.map((r) => r.ext));
}
