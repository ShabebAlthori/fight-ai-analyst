/**
 * Normalized data contracts. Every provider maps its raw payloads into these shapes so the
 * rest of the application never depends on a specific upstream format.
 */
import type { DivisionId } from '../divisions';

export type EventStatus = 'scheduled' | 'live' | 'completed' | 'cancelled' | 'postponed';
export type FightStatus = EventStatus;
export type CardSegment = 'main' | 'prelims' | 'early_prelims';
export type ResultMethod =
  | 'ko_tko'
  | 'submission'
  | 'decision_unanimous'
  | 'decision_split'
  | 'decision_majority'
  | 'decision'
  | 'draw'
  | 'no_contest'
  | 'dq'
  | 'other';

export interface NormalizedFighterRef {
  source: string;
  externalId: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  nickname?: string | null;
  country?: string | null;
  countryCode?: string | null;
  flagUrl?: string | null;
  headshotUrl?: string | null;
  bodyImageUrl?: string | null;
  heightIn?: number | null;
  reachIn?: number | null;
  weightLbs?: number | null;
  stance?: string | null;
  weightClassLabel?: string | null;
  divisionId?: DivisionId | null;
  gender?: string | null;
  sourceUrl?: string | null;
}

export interface NormalizedResult {
  outcome: 'win' | 'draw' | 'no_contest';
  winnerExternalId: string | null;
  loserExternalId: string | null;
  method: ResultMethod;
  methodDetail: string | null;
  round: number | null;
  time: string | null;
  scorecards: { scores: string[]; judges: string[] } | null;
  isOfficial: boolean;
}

export interface NormalizedFightStats {
  knockdowns: number | null;
  sigStrikesLanded: number | null;
  sigStrikesAttempted: number | null;
  totalStrikesLanded: number | null;
  totalStrikesAttempted: number | null;
  headLanded: number | null;
  headAttempted: number | null;
  bodyLanded: number | null;
  bodyAttempted: number | null;
  legLanded: number | null;
  legAttempted: number | null;
  takedownsLanded: number | null;
  takedownsAttempted: number | null;
  submissionAttempts: number | null;
  controlSeconds: number | null;
}

export interface NormalizedFight {
  source: string;
  externalId: string;
  weightClassLabel: string | null;
  divisionId: DivisionId | null;
  cardSegment: CardSegment | null;
  boutOrder: number | null;
  isMainEvent: boolean;
  isTitleFight: boolean;
  scheduledRounds: number | null;
  status: FightStatus;
  scheduledAt: Date | null;
  note: string | null;
  fighterA: NormalizedFighterRef;
  fighterB: NormalizedFighterRef;
  fighterARecord: string | null;
  fighterBRecord: string | null;
  liveRound: number | null;
  liveClock: string | null;
  result: NormalizedResult | null;
  stats: { a: NormalizedFightStats | null; b: NormalizedFightStats | null } | null;
}

export interface NormalizedVenue {
  source: string;
  externalId: string;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
}

export interface NormalizedEvent {
  source: string;
  externalId: string;
  name: string;
  shortName: string | null;
  startsAt: Date;
  status: EventStatus;
  venue: NormalizedVenue | null;
  broadcast: string | null;
  sourceUrl: string | null;
  detailLevel: 'basic' | 'full';
  sourceUpdatedAt: Date | null;
  fights: NormalizedFight[];
}

export interface NormalizedVideo {
  sourceId: string;
  provider: 'youtube' | 'espn';
  externalId: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  url: string;
  embedUrl: string | null;
  channelName: string | null;
  isOfficial: boolean;
  publishedAt: Date;
  durationSeconds: number | null;
  athleteExternalIds?: string[];
  eventExternalId?: string | null;
}

export interface NormalizedNewsArticle {
  sourceId: string;
  externalId: string | null;
  url: string;
  headline: string;
  summary: string | null;
  imageUrl: string | null;
  author: string | null;
  publishedAt: Date;
  athleteExternalIds?: string[];
  eventExternalIds?: string[];
}

export interface NormalizedHistoryEntry {
  externalFightId: string;
  eventExternalId: string | null;
  eventName: string;
  league: string | null;
  date: Date;
  result: 'W' | 'L' | 'D' | 'NC' | null;
  opponentExternalId: string | null;
  opponentName: string | null;
  method: ResultMethod | null;
  methodDetail: string | null;
  round: number | null;
  time: string | null;
  titleFight: boolean | null;
}

export interface NormalizedFighterProfile extends NormalizedFighterRef {
  birthDate: string | null;
  association: string | null;
  fightingStyle: string | null;
  active: boolean | null;
  record: {
    wins: number;
    losses: number;
    draws: number;
    noContests: number | null;
    koTkoWins: number | null;
    submissionWins: number | null;
    decisionWins: number | null;
    koTkoLosses: number | null;
    submissionLosses: number | null;
  } | null;
  history: NormalizedHistoryEntry[];
}

export interface NormalizedFighterStats {
  sigStrikesLandedPerMin: number | null;
  sigStrikeAccuracy: number | null;
  sigStrikesAbsorbedPerMin: number | null;
  sigStrikeDefense: number | null;
  takedownAvg: number | null;
  takedownAccuracy: number | null;
  takedownDefense: number | null;
  submissionAvg: number | null;
  koPercentage: number | null;
  decisionPercentage: number | null;
}

export interface RankingEntry {
  divisionKey: string;
  divisionLabel: string;
  rank: number; // 0 = champion
  isChampion: boolean;
  isInterimChampion: boolean;
  fighterName: string;
  record: string | null;
  movement: 'up' | 'down' | 'steady' | 'new' | null;
  movementBy: number | null;
  countryName: string | null;
}

export interface RankingsSnapshot {
  releasedOn: string | null; // ISO date
  releaseNote: string | null;
  entries: RankingEntry[];
}
