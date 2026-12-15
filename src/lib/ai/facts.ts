/**
 * Matchup facts for the AI analyst: everything is read from our own database (synced from the
 * sources listed on /sources). Nothing here is generated. The same object is shown to the reader
 * as "Facts from the data" and given to the model as its only knowledge of the bout.
 */
import 'server-only';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { fighterHistory, getFighterById, type FighterFull } from '../data/fighters';
import { latestSnapshot, rankedExternalIds, rankingsForFighters } from '../data/rankings';
import { headToHead } from '../data/results';
import { METRICS, currentStreak, lastN, opponentQuality, type MetricKey } from '../fighter-metrics';
import { ageFrom, inchesToCm } from '../format';
import { getDivision } from '../divisions';

export type Side = 'a' | 'b';

export interface FighterFacts {
  id: number;
  slug: string;
  name: string;
  nickname: string | null;
  headshotUrl: string | null;
  flagUrl: string | null;
  country: string | null;
  countryCode: string | null;
  division: string | null;
  record: { wins: number; losses: number; draws: number; noContests: number | null } | null;
  /** Record printed on the event card when the profile has not been synced yet. */
  cardRecord: string | null;
  finishes: {
    koTkoWins: number | null;
    submissionWins: number | null;
    decisionWins: number | null;
    koTkoLosses: number | null;
    submissionLosses: number | null;
  } | null;
  age: number | null;
  heightIn: number | null;
  heightCm: number | null;
  reachIn: number | null;
  reachCm: number | null;
  stance: string | null;
  ranking: { division: string; rank: number; champion: boolean; interim: boolean }[];
  stats: Partial<Record<MetricKey, number>>;
  missingStats: MetricKey[];
  streak: { kind: 'W' | 'L'; count: number } | null;
  lastFights: { date: string; opponent: string | null; result: string; method: string | null; round: number | null; event: string }[];
  /** Of the recent opponents we could match, how many are in the current rankings. */
  recentRankedOpponents: { ranked: number; total: number } | null;
  proBoutsOnFile: number;
  profileSyncedAt: string | null;
}

export interface MatchupFacts {
  fight: {
    id: number;
    event: string;
    eventSlug: string;
    date: string;
    division: string | null;
    weightClassLabel: string | null;
    scheduledRounds: number | null;
    titleFight: boolean;
    mainEvent: boolean;
    status: string;
    confirmation: string;
  } | null;
  a: FighterFacts;
  b: FighterFacts;
  previousMeetings: { date: string; winner: string | null; method: string | null; round: number | null; event: string }[];
  rankingsDate: string | null;
  /** 'limited' when a side has no record or no career statistics: the analysis must say so. */
  completeness: 'good' | 'limited';
}

const day = (d: Date) => d.toISOString().slice(0, 10);

async function fighterFacts(f: FighterFull, cardRecord: string | null, ranks: Awaited<ReturnType<typeof rankingsForFighters>>, rankedExt: Set<string>): Promise<FighterFacts> {
  const history = await fighterHistory(f.id);
  const recent = lastN(history, 5);
  const stats: Partial<Record<MetricKey, number>> = {};
  const missingStats: MetricKey[] = [];
  for (const m of METRICS) {
    const v = f.stats?.[m.key];
    if (v == null) missingStats.push(m.key);
    else stats[m.key] = Math.round(v * 100) / 100;
  }
  const r = f.record;
  return {
    id: f.id,
    slug: f.slug,
    name: f.fullName,
    nickname: f.nickname,
    headshotUrl: f.headshotUrl,
    flagUrl: f.flagUrl,
    country: f.country,
    countryCode: f.countryCode,
    division: f.weightDivisionId,
    record: r ? { wins: r.wins, losses: r.losses, draws: r.draws, noContests: r.noContests } : null,
    cardRecord: r ? null : cardRecord,
    finishes: r
      ? { koTkoWins: r.koTkoWins, submissionWins: r.submissionWins, decisionWins: r.decisionWins, koTkoLosses: r.koTkoLosses, submissionLosses: r.submissionLosses }
      : null,
    age: ageFrom(f.birthDate),
    heightIn: f.heightIn,
    heightCm: inchesToCm(f.heightIn),
    reachIn: f.reachIn,
    reachCm: inchesToCm(f.reachIn),
    stance: f.stance,
    ranking: ranks
      .filter((x) => x.fighterId === f.id)
      .sort((x, y) => Number(x.divisionKey.endsWith('p4p')) - Number(y.divisionKey.endsWith('p4p')) || x.rank - y.rank)
      .map((x) => ({ division: x.divisionKey, rank: x.rank, champion: x.isChampion, interim: x.isInterimChampion })),
    stats,
    missingStats,
    streak: currentStreak(history),
    lastFights: recent.map((h) => ({
      date: day(h.date),
      opponent: h.opponentName,
      result: h.result!,
      method: [h.method, h.methodDetail].filter(Boolean).join(' — ') || null,
      round: h.round,
      event: h.eventName,
    })),
    recentRankedOpponents: opponentQuality(recent, rankedExt),
    proBoutsOnFile: history.filter((h) => h.result).length,
    profileSyncedAt: f.profileSyncedAt ? f.profileSyncedAt.toISOString() : null,
  };
}

export type MatchupRequest = { fightId: number } | { aId: number; bId: number };

export async function buildMatchupFacts(req: MatchupRequest): Promise<MatchupFacts | null> {
  const db = await getDb();
  let fight: MatchupFacts['fight'] = null;
  let aId: number;
  let bId: number;
  let cardA: string | null = null;
  let cardB: string | null = null;

  if ('fightId' in req) {
    const row = await db.query.fights.findFirst({
      where: eq(s.fights.id, req.fightId),
      with: { event: { columns: { name: true, slug: true, startsAt: true } } },
    });
    if (!row || row.fighterAId == null || row.fighterBId == null) return null;
    aId = row.fighterAId;
    bId = row.fighterBId;
    cardA = row.fighterARecord;
    cardB = row.fighterBRecord;
    fight = {
      id: row.id,
      event: row.event.name,
      eventSlug: row.event.slug,
      date: (row.scheduledAt ?? row.event.startsAt).toISOString(),
      division: row.weightDivisionId,
      weightClassLabel: row.weightClassLabel,
      scheduledRounds: row.scheduledRounds,
      titleFight: row.isTitleFight,
      mainEvent: row.isMainEvent,
      status: row.status,
      confirmation: row.confirmation,
    };
  } else {
    aId = req.aId;
    bId = req.bId;
  }
  if (aId === bId) return null;

  const [fa, fb, ranks, rankedExt, h2h, snap] = await Promise.all([
    getFighterById(aId),
    getFighterById(bId),
    rankingsForFighters([aId, bId]),
    rankedExternalIds(),
    headToHead(aId, bId),
    latestSnapshot(),
  ]);
  if (!fa || !fb) return null;
  const [a, b] = await Promise.all([fighterFacts(fa, cardA, ranks, rankedExt), fighterFacts(fb, cardB, ranks, rankedExt)]);

  let previousMeetings: MatchupFacts['previousMeetings'] = h2h.map((m) => ({
    date: day(m.date),
    winner: m.outcome === 'win' ? (m.winnerId === fa.id ? fa.fullName : fb.fullName) : null,
    method: m.method,
    round: m.round,
    event: m.eventName,
  }));
  if (!previousMeetings.length) {
    // Fall back to A's full professional history (covers bouts outside the UFC events we hold).
    const hist = await fighterHistory(fa.id);
    previousMeetings = hist
      .filter((h) => h.result && h.opponentExternalId === fb.externalId)
      .map((h) => ({
        date: day(h.date),
        winner: h.result === 'W' ? fa.fullName : h.result === 'L' ? fb.fullName : null,
        method: h.method,
        round: h.round,
        event: h.eventName,
      }));
  }

  const thin = (f: FighterFacts) => (!f.record && !f.cardRecord) || Object.keys(f.stats).length === 0;
  return {
    fight,
    a,
    b,
    previousMeetings,
    rankingsDate: snap ? (snap.releasedOn ?? day(snap.fetchedAt)) : null,
    completeness: thin(a) || thin(b) ? 'limited' : 'good',
  };
}

/** The part of the facts that the model sees (no image URLs, ids or sync timestamps). */
export function factsForModel(f: MatchupFacts) {
  const side = (x: FighterFacts) => ({
    name: x.name,
    nickname: x.nickname,
    country: x.country,
    division: x.division ? (getDivision(x.division)?.nameEn ?? x.division) : null,
    record: x.record ? `${x.record.wins}-${x.record.losses}-${x.record.draws}${x.record.noContests ? ` (${x.record.noContests} NC)` : ''}` : x.cardRecord,
    finishes: x.finishes,
    age: x.age,
    height: x.heightIn != null ? `${x.heightIn} in (${x.heightCm} cm)` : null,
    reach: x.reachIn != null ? `${x.reachIn} in (${x.reachCm} cm)` : null,
    stance: x.stance,
    ranking: x.ranking.map((r) => (r.champion ? `${r.interim ? 'interim ' : ''}champion, ${r.division}` : `#${r.rank} ${r.division}`)),
    careerStats: x.stats,
    careerStatsNotAvailable: x.missingStats,
    currentStreak: x.streak ? `${x.streak.count}${x.streak.kind}` : null,
    lastFights: x.lastFights,
    recentOpponentsCurrentlyRanked: x.recentRankedOpponents ? `${x.recentRankedOpponents.ranked} of ${x.recentRankedOpponents.total}` : null,
    professionalBoutsOnFile: x.proBoutsOnFile,
  });
  return {
    bout: f.fight && {
      event: f.fight.event,
      date: f.fight.date.slice(0, 10),
      weightClass: f.fight.division ? (getDivision(f.fight.division)?.nameEn ?? f.fight.weightClassLabel) : f.fight.weightClassLabel,
      scheduledRounds: f.fight.scheduledRounds,
      titleFight: f.fight.titleFight,
      mainEvent: f.fight.mainEvent,
      status: f.fight.status,
    },
    fighterA: side(f.a),
    fighterB: side(f.b),
    previousMeetings: f.previousMeetings,
    rankingsAsOf: f.rankingsDate,
    dataCompleteness: f.completeness,
  };
}

/** Cache key: changes whenever the facts the model would see change. */
export function factsHash(f: MatchupFacts, promptVersion: string) {
  return createHash('sha256').update(promptVersion).update(JSON.stringify(factsForModel(f))).digest('hex');
}
