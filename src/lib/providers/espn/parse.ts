/**
 * Pure parsers for ESPN MMA JSON payloads → normalized contracts.
 * Validated with zod; malformed items are skipped (and counted) rather than guessed.
 */
import { z } from 'zod';
import { divisionFromLabel } from '../../divisions';
import { flagCodeFromUrl, resolveCountryCode } from '../../countries';
import { normalizeName, parseHeightInches, parseInches, parseLbs, parseRecord, stripHtml } from '../../text';
import type {
  CardSegment,
  EventStatus,
  NormalizedEvent,
  NormalizedFight,
  NormalizedFightStats,
  NormalizedFighterProfile,
  NormalizedFighterRef,
  NormalizedFighterStats,
  NormalizedHistoryEntry,
  NormalizedNewsArticle,
  NormalizedResult,
  NormalizedVideo,
  ResultMethod,
} from '../types';

export const ESPN = 'espn';

/* ----------------------------- zod schemas ----------------------------- */

const num = z.union([z.number(), z.string()]).nullish();

const StatusSchema = z.object({
  clock: num,
  displayClock: z.string().nullish(),
  period: num,
  type: z
    .object({
      name: z.string().nullish(),
      state: z.string().nullish(),
      completed: z.boolean().nullish(),
      description: z.string().nullish(),
    })
    .nullish(),
  result: z
    .object({
      name: z.string().nullish(),
      displayName: z.string().nullish(),
      shortDisplayName: z.string().nullish(),
      description: z.string().nullish(),
      displayDescription: z.string().nullish(),
    })
    .nullish(),
});

const AthleteSchema = z.object({
  id: z.string().nullish(),
  fullName: z.string().nullish(),
  displayName: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  nickname: z.string().nullish(),
  flag: z.object({ href: z.string().nullish(), alt: z.string().nullish() }).nullish(),
  country: z.string().nullish(),
  headshot: z.object({ href: z.string().nullish() }).nullish(),
  images: z.array(z.object({ href: z.string(), rel: z.array(z.string()).nullish() })).nullish(),
  displayHeight: z.string().nullish(),
  displayWeight: z.string().nullish(),
  displayReach: z.string().nullish(),
  stance: z.object({ text: z.string().nullish() }).nullish(),
  weightClass: z.object({ text: z.string().nullish() }).nullish(),
  gender: z.string().nullish(),
  link: z.object({ href: z.string().nullish() }).nullish(),
});

const StatSchema = z.object({
  name: z.string(),
  value: z.union([z.number(), z.string()]).nullish(),
  displayValue: z.string().nullish(),
});

const CompetitorSchema = z.object({
  id: z.string(),
  order: z.number().nullish(),
  winner: z.boolean().nullish(),
  athlete: AthleteSchema,
  records: z.array(z.object({ summary: z.string().nullish() })).nullish(),
  displayRecord: z.string().nullish(),
  stats: z.array(StatSchema).nullish(),
});

const CompetitionSchema = z.object({
  id: z.string(),
  date: z.string().nullish(),
  type: z.object({ text: z.string().nullish(), abbreviation: z.string().nullish() }).nullish(),
  status: StatusSchema,
  competitors: z.array(CompetitorSchema).min(2),
  format: z.object({ regulation: z.object({ periods: z.number().nullish() }).nullish() }).nullish(),
  cardSegment: z.union([z.object({ name: z.string().nullish(), description: z.string().nullish() }), z.null()]).nullish(),
  matchNumber: z.number().nullish(),
  note: z.string().nullish(),
  details: z.array(z.object({ type: z.object({ id: z.string().nullish(), text: z.string().nullish() }) })).nullish(),
  judgesScores: z.string().nullish(),
  officials: z
    .array(
      z.object({
        firstName: z.string().nullish(),
        lastName: z.string().nullish(),
        position: z.object({ name: z.string().nullish() }).nullish(),
      }),
    )
    .nullish(),
  venue: z
    .object({
      id: z.string().nullish(),
      fullName: z.string().nullish(),
      address: z.object({ city: z.string().nullish(), state: z.string().nullish(), country: z.string().nullish() }).nullish(),
    })
    .nullish(),
  broadcast: z.string().nullish(),
});
type Competition = z.infer<typeof CompetitionSchema>;

const ScoreboardEventSchema = z.object({
  id: z.string(),
  date: z.string(),
  name: z.string(),
  shortName: z.string().nullish(),
  competitions: z.array(z.unknown()),
  status: z.object({ type: z.object({ name: z.string().nullish(), state: z.string().nullish() }).nullish() }).nullish(),
  venues: z.array(z.unknown()).nullish(),
  links: z.array(z.object({ href: z.string(), rel: z.array(z.string()).nullish() })).nullish(),
});

const ScoreboardSchema = z.object({
  leagues: z
    .array(
      z.object({
        calendar: z
          .array(
            z.object({
              label: z.string(),
              startDate: z.string(),
              event: z.object({ $ref: z.string() }).nullish(),
            }),
          )
          .nullish(),
      }),
    )
    .nullish(),
  events: z.array(z.unknown()).default([]),
});

/* ----------------------------- helpers ----------------------------- */

export interface ParseReport {
  skipped: number;
  errors: string[];
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function mapStatus(type: { name?: string | null; state?: string | null } | null | undefined): EventStatus {
  const name = (type?.name || '').toUpperCase();
  if (name.includes('CANCEL')) return 'cancelled';
  if (name.includes('POSTPONE')) return 'postponed';
  if (type?.state === 'in') return 'live';
  if (type?.state === 'post' || name === 'STATUS_FINAL') return 'completed';
  return 'scheduled';
}

/** Maps ESPN result names/labels to the normalized method enum. */
export function mapMethod(name: string | null | undefined, label?: string | null): ResultMethod {
  const s = `${name ?? ''} ${label ?? ''}`.toLowerCase();
  if (!s.trim()) return 'other';
  if (s.includes('no contest') || s.includes('no-contest') || /\bnc\b/.test(s)) return 'no_contest';
  if (s.includes('draw')) return 'draw';
  if (s.includes('disqualif') || /\bdq\b/.test(s)) return 'dq';
  if (s.includes('decision')) {
    if (s.includes('unanimous')) return 'decision_unanimous';
    if (s.includes('split')) return 'decision_split';
    if (s.includes('majority')) return 'decision_majority';
    return 'decision';
  }
  if (s.includes('submission')) return 'submission';
  if (s.includes('kotko') || s.includes('ko/tko') || /\bt?ko\b/.test(s) || s.includes('knockout') || s.includes('tko')) return 'ko_tko';
  return 'other';
}

/** "TKO - Doctor's Stoppage" → "Doctor's Stoppage" */
function methodDetailFromLabel(label: string | null | undefined) {
  if (!label) return null;
  const parts = label.split(' - ');
  if (parts.length > 1 && !/^decision$/i.test(parts[0].trim())) return parts.slice(1).join(' - ').trim();
  return null;
}

function mapSegment(name: string | null | undefined, description?: string | null): CardSegment | null {
  const s = `${name ?? ''} ${description ?? ''}`.toLowerCase();
  if (!s.trim()) return null;
  if (s.includes('early') || s.includes('prelims2')) return 'early_prelims';
  if (s.includes('prelim')) return 'prelims';
  if (s.includes('main')) return 'main';
  return null;
}

function headshot(a: z.infer<typeof AthleteSchema>) {
  return a.headshot?.href ?? null;
}

export function athleteRef(a: z.infer<typeof AthleteSchema>, idFallback: string): NormalizedFighterRef {
  const flagUrl = a.flag?.href ?? null;
  const flagCode = flagCodeFromUrl(flagUrl);
  const countryName = a.country ?? (a.flag?.alt && a.flag.alt !== 'default' ? a.flag.alt : null);
  const label = a.weightClass?.text ?? null;
  return {
    source: ESPN,
    externalId: a.id ?? idFallback,
    fullName: a.fullName || a.displayName || 'Unknown',
    firstName: a.firstName ?? null,
    lastName: a.lastName ?? null,
    nickname: a.nickname ?? null,
    country: countryName,
    countryCode: flagCode === 'blank' ? null : resolveCountryCode(flagCode, countryName),
    flagUrl: flagCode === 'blank' ? null : flagUrl,
    headshotUrl: headshot(a),
    bodyImageUrl: a.images?.find((i) => i.rel?.includes('leftStance'))?.href ?? null,
    heightIn: parseHeightInches(a.displayHeight),
    reachIn: parseInches(a.displayReach),
    weightLbs: parseLbs(a.displayWeight),
    stance: a.stance?.text ?? null,
    weightClassLabel: label,
    divisionId: divisionFromLabel(label, a.gender),
    gender: a.gender ? a.gender.toLowerCase() : null,
    sourceUrl: a.link?.href ?? null,
  };
}

function fractionStat(stats: z.infer<typeof StatSchema>[], name: string): [number | null, number | null] {
  const s = stats.find((x) => x.name === name);
  if (!s?.displayValue) return [null, null];
  const m = s.displayValue.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) return [Number(m[1]), Number(m[2])];
  return [toNum(s.value), null];
}

function scalarStat(stats: z.infer<typeof StatSchema>[], name: string) {
  const s = stats.find((x) => x.name === name);
  return s ? toNum(s.value) : null;
}

function parseCompetitorStats(stats: z.infer<typeof StatSchema>[] | null | undefined): NormalizedFightStats | null {
  if (!stats || stats.length === 0) return null;
  const [sigL, sigA] = fractionStat(stats, 'sigStrikes');
  const [totL, totA] = fractionStat(stats, 'totalStrikes');
  const [hL, hA] = fractionStat(stats, 'headStrikes');
  const [bL, bA] = fractionStat(stats, 'bodyStrikes');
  const [lL, lA] = fractionStat(stats, 'legStrikes');
  const [tdL, tdA] = fractionStat(stats, 'takedowns');
  return {
    knockdowns: scalarStat(stats, 'knockDowns'),
    sigStrikesLanded: sigL,
    sigStrikesAttempted: sigA,
    totalStrikesLanded: totL,
    totalStrikesAttempted: totA,
    headLanded: hL,
    headAttempted: hA,
    bodyLanded: bL,
    bodyAttempted: bA,
    legLanded: lL,
    legAttempted: lA,
    takedownsLanded: tdL,
    takedownsAttempted: tdA,
    submissionAttempts: scalarStat(stats, 'submissions'),
    controlSeconds: scalarStat(stats, 'timeInControl'),
  };
}

function parseResult(c: Competition, status: EventStatus): NormalizedResult | null {
  if (status !== 'completed') return null;
  const [x, y] = c.competitors;
  const winner = c.competitors.find((k) => k.winner === true) ?? null;
  const loser = winner ? c.competitors.find((k) => k !== winner) ?? null : null;
  const r = c.status.result;
  let method: ResultMethod;
  let detail: string | null = null;
  let isOfficial = true;
  if (r && (r.name || r.displayName)) {
    method = mapMethod(r.name, r.displayName);
    detail = r.description || r.displayDescription || methodDetailFromLabel(r.displayName) || null;
  } else {
    // Season listings only carry "Unofficial Winner <Method>" play details.
    const d = c.details?.find((k) => /winner/i.test(k.type.text ?? ''));
    if (!d) return winner ? null : null;
    method = mapMethod(d.type.text?.replace(/unofficial winner/i, '') ?? null);
    isOfficial = !/unofficial/i.test(d.type.text ?? '');
  }
  const round = toNum(c.status.period);
  const time = c.status.displayClock && c.status.displayClock !== '-' ? c.status.displayClock : null;
  const judges = (c.officials ?? [])
    .filter((o) => o.position?.name?.toLowerCase() === 'judge')
    .map((o) => [o.firstName, o.lastName].filter(Boolean).join(' '));
  const scorecards = c.judgesScores
    ? { scores: c.judgesScores.split('|').map((s) => s.trim()).filter(Boolean), judges }
    : null;

  if (method === 'no_contest') {
    return { outcome: 'no_contest', winnerExternalId: null, loserExternalId: null, method, methodDetail: detail, round, time, scorecards, isOfficial };
  }
  if (method === 'draw' || (!winner && x && y && method.startsWith('decision'))) {
    return { outcome: 'draw', winnerExternalId: null, loserExternalId: null, method: 'draw', methodDetail: detail, round, time, scorecards, isOfficial };
  }
  if (!winner || !loser) return null;
  return {
    outcome: 'win',
    winnerExternalId: winner.athlete.id ?? winner.id,
    loserExternalId: loser.athlete.id ?? loser.id,
    method,
    methodDetail: detail,
    round,
    time,
    scorecards,
    isOfficial,
  };
}

function parseCompetition(raw: unknown, report: ParseReport, segmentHint?: CardSegment | null): NormalizedFight | null {
  const parsed = CompetitionSchema.safeParse(raw);
  if (!parsed.success) {
    report.skipped++;
    report.errors.push(parsed.error.issues.slice(0, 2).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    return null;
  }
  const c = parsed.data;
  // Fighter A = order 1 (red corner on ESPN), B = order 2.
  const sorted = [...c.competitors].sort((p, q) => (p.order ?? 9) - (q.order ?? 9));
  const [a, b] = sorted;
  const status = mapStatus(c.status.type);
  const note = c.note ?? null;
  const label = c.type?.text ?? c.type?.abbreviation ?? null;
  const segment = segmentHint ?? mapSegment(c.cardSegment?.name, c.cardSegment?.description);
  return {
    source: ESPN,
    externalId: c.id,
    weightClassLabel: label,
    divisionId: divisionFromLabel(label),
    cardSegment: segment,
    boutOrder: c.matchNumber ?? null,
    isMainEvent: /main event/i.test(note ?? '') || c.matchNumber === 1,
    isTitleFight: /title/i.test(note ?? ''),
    scheduledRounds: c.format?.regulation?.periods ?? null,
    status,
    scheduledAt: c.date ? new Date(c.date) : null,
    note,
    fighterA: athleteRef(a.athlete, a.id),
    fighterB: athleteRef(b.athlete, b.id),
    fighterARecord: a.displayRecord ?? a.records?.[0]?.summary ?? null,
    fighterBRecord: b.displayRecord ?? b.records?.[0]?.summary ?? null,
    liveRound: status === 'live' ? toNum(c.status.period) : null,
    liveClock: status === 'live' ? c.status.displayClock ?? null : null,
    result: parseResult(c, status),
    stats: a.stats || b.stats ? { a: parseCompetitorStats(a.stats), b: parseCompetitorStats(b.stats) } : null,
  };
}

function deriveEventStatus(fights: NormalizedFight[], fallback: EventStatus): EventStatus {
  if (fights.length === 0) return fallback;
  if (fights.some((f) => f.status === 'live')) return 'live';
  const active = fights.filter((f) => f.status !== 'cancelled' && f.status !== 'postponed');
  if (active.length === 0) return fights.every((f) => f.status === 'postponed') ? 'postponed' : 'cancelled';
  if (active.every((f) => f.status === 'completed')) return 'completed';
  if (active.some((f) => f.status === 'completed')) return 'live';
  return fallback === 'completed' ? 'completed' : 'scheduled';
}

export function fightcenterUrl(eventId: string) {
  return `https://www.espn.com/mma/fightcenter/_/id/${eventId}/league/ufc`;
}

/**
 * Season listings carry no bout order. The main event is identified from the event title
 * ("UFC 335: Oliveira vs. Lopes"); failing that, the last bout of the latest time slot.
 */
export function findMainEvent(eventName: string, fights: NormalizedFight[]): NormalizedFight | null {
  const m = eventName.split(':').slice(1).join(':').match(/(.+?)\s+vs\.?\s+(.+?)(?:\s+\d+)?$/i);
  if (m) {
    const [x, y] = [normalizeName(m[1]), normalizeName(m[2])];
    const hit = fights.find((f) => {
      const a = normalizeName(f.fighterA.fullName);
      const b = normalizeName(f.fighterB.fullName);
      return (a.endsWith(x) && b.endsWith(y)) || (a.endsWith(y) && b.endsWith(x));
    });
    if (hit) return hit;
  }
  if (!fights.length) return null;
  const latest = Math.max(...fights.map((f) => f.scheduledAt?.getTime() ?? 0));
  const slot = fights.filter((f) => (f.scheduledAt?.getTime() ?? 0) === latest);
  return slot[slot.length - 1] ?? null;
}

/* ----------------------------- scoreboard ----------------------------- */

export interface ScoreboardCalendarItem {
  label: string;
  startDate: Date;
  externalId: string | null;
}

export function parseScoreboard(json: unknown): {
  calendar: ScoreboardCalendarItem[];
  events: NormalizedEvent[];
  report: ParseReport;
} {
  const report: ParseReport = { skipped: 0, errors: [] };
  const sb = ScoreboardSchema.parse(json);
  const calendar = (sb.leagues?.[0]?.calendar ?? []).map((c) => ({
    label: c.label,
    startDate: new Date(c.startDate),
    externalId: c.event?.$ref.match(/events\/(\d+)/)?.[1] ?? null,
  }));
  const events: NormalizedEvent[] = [];
  for (const raw of sb.events) {
    const p = ScoreboardEventSchema.safeParse(raw);
    if (!p.success) {
      report.skipped++;
      continue;
    }
    const e = p.data;
    const fights = e.competitions
      .map((c) => parseCompetition(c, report))
      .filter((f): f is NormalizedFight => f !== null);
    const firstComp = CompetitionSchema.safeParse(e.competitions[0]);
    const venue = firstComp.success ? firstComp.data.venue : null;
    fights.forEach((f) => {
      f.boutOrder = null;
      f.isMainEvent = false;
    });
    const main = findMainEvent(e.name, fights);
    if (main) main.isMainEvent = true;
    const fallback = mapStatus(e.status?.type ?? null);
    events.push({
      source: ESPN,
      externalId: e.id,
      name: e.name,
      shortName: e.shortName ?? null,
      startsAt: new Date(e.date),
      status: deriveEventStatus(fights, fallback),
      venue: venue?.fullName
        ? {
            source: ESPN,
            externalId: venue.id ?? venue.fullName,
            name: venue.fullName,
            city: venue.address?.city ?? null,
            state: venue.address?.state ?? null,
            country: venue.address?.country ?? null,
          }
        : null,
      broadcast: firstComp.success ? firstComp.data.broadcast ?? null : null,
      sourceUrl: fightcenterUrl(e.id),
      detailLevel: 'basic',
      sourceUpdatedAt: null,
      fights,
    });
  }
  return { calendar, events, report };
}

/* ----------------------------- fightcenter ----------------------------- */

const FightcenterSchema = z.object({
  event: z.object({ id: z.string(), date: z.string(), name: z.string(), shortName: z.string().nullish() }),
  venue: z
    .object({
      id: z.string().nullish(),
      fullName: z.string().nullish(),
      address: z.object({ city: z.string().nullish(), state: z.string().nullish(), country: z.string().nullish() }).nullish(),
    })
    .nullish(),
  cards: z
    .record(
      z.string(),
      z.object({
        name: z.string().nullish(),
        displayName: z.string().nullish(),
        competitions: z.array(z.unknown()).default([]),
        broadcasts: z.array(z.object({ media: z.object({ shortName: z.string().nullish() }).nullish() })).nullish(),
      }),
    )
    .nullish(),
  videos: z.array(z.unknown()).nullish(),
  meta: z.object({ lastUpdatedAt: z.string().nullish(), gameState: z.string().nullish() }).nullish(),
});

export function parseFightcenter(json: unknown): { event: NormalizedEvent; videos: NormalizedVideo[]; report: ParseReport } {
  const report: ParseReport = { skipped: 0, errors: [] };
  const fc = FightcenterSchema.parse(json);
  const fights: NormalizedFight[] = [];
  let broadcast: string | null = null;
  for (const [key, card] of Object.entries(fc.cards ?? {})) {
    const seg = mapSegment(key, card.displayName);
    broadcast ??= card.broadcasts?.[0]?.media?.shortName ?? null;
    for (const raw of card.competitions) {
      const f = parseCompetition(raw, report, seg);
      if (f) fights.push(f);
    }
  }
  fights.sort((a, b) => (a.boutOrder ?? 99) - (b.boutOrder ?? 99));
  const gameState = fc.meta?.gameState;
  const fallback: EventStatus = gameState === 'post' ? 'completed' : gameState === 'in' ? 'live' : 'scheduled';
  const event: NormalizedEvent = {
    source: ESPN,
    externalId: fc.event.id,
    name: fc.event.name,
    shortName: fc.event.shortName ?? null,
    startsAt: new Date(fc.event.date),
    status: deriveEventStatus(fights, fallback),
    venue: fc.venue?.fullName
      ? {
          source: ESPN,
          externalId: fc.venue.id ?? fc.venue.fullName,
          name: fc.venue.fullName,
          city: fc.venue.address?.city ?? null,
          state: fc.venue.address?.state ?? null,
          country: fc.venue.address?.country ?? null,
        }
      : null,
    broadcast,
    sourceUrl: fightcenterUrl(fc.event.id),
    detailLevel: 'full',
    sourceUpdatedAt: fc.meta?.lastUpdatedAt ? new Date(fc.meta.lastUpdatedAt) : null,
    fights,
  };
  const videos = (fc.videos ?? []).map((v) => parseEspnVideo(v, fc.event.id)).filter((v): v is NormalizedVideo => v !== null);
  return { event, videos, report };
}

/* ----------------------------- videos ----------------------------- */

const EspnVideoSchema = z.object({
  id: z.union([z.number(), z.string()]),
  headline: z.string().nullish(),
  title: z.string().nullish(),
  description: z.string().nullish(),
  originalPublishDate: z.string().nullish(),
  lastModified: z.string().nullish(),
  duration: z.number().nullish(),
  thumbnail: z.string().nullish(),
  posterImages: z.object({ default: z.object({ href: z.string().nullish() }).nullish() }).nullish(),
  links: z
    .object({
      web: z.object({ href: z.string().nullish() }).nullish(),
    })
    .nullish(),
  categories: z.array(z.object({ type: z.string().nullish(), athleteId: z.number().nullish() })).nullish(),
});

export function parseEspnVideo(raw: unknown, eventExternalId?: string | null): NormalizedVideo | null {
  const p = EspnVideoSchema.safeParse(raw);
  if (!p.success) return null;
  const v = p.data;
  const url = v.links?.web?.href;
  const published = v.originalPublishDate ?? v.lastModified;
  if (!url || !published) return null;
  return {
    sourceId: ESPN,
    provider: 'espn',
    externalId: String(v.id),
    title: v.headline || v.title || 'Video',
    description: v.description ?? null,
    thumbnailUrl: v.thumbnail ?? v.posterImages?.default?.href ?? null,
    url,
    embedUrl: null, // ESPN clips are geo-restricted; we link out instead of embedding.
    channelName: 'ESPN',
    isOfficial: false,
    publishedAt: new Date(published),
    durationSeconds: v.duration ?? null,
    athleteExternalIds: (v.categories ?? [])
      .filter((c) => c.type === 'athlete' && c.athleteId)
      .map((c) => String(c.athleteId)),
    eventExternalId: eventExternalId ?? null,
  };
}

/* ----------------------------- athlete ----------------------------- */

const AthleteProfileSchema = z.object({
  athlete: AthleteSchema.extend({
    id: z.string(),
    displayDOB: z.string().nullish(),
    dateOfBirth: z.string().nullish(),
    age: z.number().nullish(),
    citizenship: z.string().nullish(),
    citizenshipCountry: z.object({ abbreviation: z.string().nullish() }).nullish(),
    association: z.object({ name: z.string().nullish() }).nullish(),
    displayFightingStyle: z.string().nullish(),
    active: z.boolean().nullish(),
    links: z.array(z.object({ href: z.string(), rel: z.array(z.string()).nullish() })).nullish(),
    statsSummary: z
      .object({ statistics: z.array(z.object({ name: z.string(), displayValue: z.string().nullish() })).nullish() })
      .nullish(),
  }),
  events: z.array(z.string()).nullish(),
  eventsMap: z
    .record(
      z.string(),
      z.object({
        id: z.string(),
        name: z.string(),
        gameDate: z.string(),
        gameResult: z.string().nullish(),
        opponent: z.object({ id: z.string().nullish(), displayName: z.string().nullish() }).nullish(),
        status: z
          .object({
            displayClock: z.string().nullish(),
            period: num,
            result: z.object({ name: z.string().nullish(), displayName: z.string().nullish() }).nullish(),
          })
          .nullish(),
        titleFight: z.boolean().nullish(),
      }),
    )
    .nullish(),
  videos: z.array(z.unknown()).nullish(),
});

/** "14/7/1988" (D/M/Y as served) → "1988-07-14". */
function parseDob(display: string | null | undefined): string | null {
  if (!display) return null;
  const m = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function pair(stats: { name: string; displayValue?: string | null }[] | null | undefined, name: string): [number | null, number | null] {
  const s = stats?.find((x) => x.name === name)?.displayValue;
  const m = s?.match(/^(\d+)-(\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : [null, null];
}

export function parseAthlete(json: unknown): { profile: NormalizedFighterProfile; videos: NormalizedVideo[] } {
  const p = AthleteProfileSchema.parse(json);
  const a = p.athlete;
  const base = athleteRef(a, a.id);
  const citizenshipCode = a.citizenshipCountry?.abbreviation?.toLowerCase() ?? flagCodeFromUrl(a.flag?.href);
  const stats = a.statsSummary?.statistics;
  const wld = parseRecord(stats?.find((s) => s.name === 'wins-losses-draws')?.displayValue);
  const [koW, koL] = pair(stats, 'tkos-tkoLosses');
  const [subW, subL] = pair(stats, 'submissions-submissionLosses');

  const history: NormalizedHistoryEntry[] = [];
  for (const key of p.events ?? []) {
    const e = p.eventsMap?.[key];
    if (!e) continue;
    const league = key.match(/~l:(\d+)/)?.[1] ?? null;
    const fightId = key.match(/~c:(\d+)/)?.[1] ?? key;
    const rawResult = (e.gameResult || '').toUpperCase();
    const label = e.status?.result?.displayName ?? null;
    const method = label || e.status?.result?.name ? mapMethod(e.status?.result?.name, label) : null;
    history.push({
      externalFightId: fightId,
      eventExternalId: e.id,
      eventName: e.name,
      league: league === '3321' ? 'UFC' : league,
      date: new Date(e.gameDate),
      result:
        rawResult === 'W' || rawResult === 'L' || rawResult === 'D'
          ? rawResult
          : rawResult.includes('NC') || method === 'no_contest'
            ? 'NC'
            : rawResult === 'T' || method === 'draw'
              ? 'D'
              : null,
      opponentExternalId: e.opponent?.id ?? null,
      opponentName: e.opponent?.displayName ?? null,
      method,
      methodDetail: methodDetailFromLabel(label),
      round: toNum(e.status?.period),
      time: e.status?.displayClock ?? null,
      titleFight: e.titleFight ?? null,
    });
  }

  // Decision wins: counted from the bout history when it covers the full record; otherwise unknown.
  let decisionWins: number | null = null;
  if (wld) {
    const wins = history.filter((h) => h.result === 'W');
    if (wins.length === wld.wins && wins.every((h) => h.method)) {
      decisionWins = wins.filter((h) => h.method?.startsWith('decision')).length;
    }
  }

  const profile: NormalizedFighterProfile = {
    ...base,
    country: a.citizenship ?? base.country,
    countryCode: resolveCountryCode(citizenshipCode, a.citizenship ?? base.country),
    birthDate: a.dateOfBirth ? a.dateOfBirth.slice(0, 10) : parseDob(a.displayDOB),
    association: a.association?.name ?? null,
    fightingStyle: a.displayFightingStyle ?? null,
    active: a.active ?? null,
    sourceUrl: a.links?.find((l) => l.rel?.includes('overview'))?.href ?? base.sourceUrl,
    record: wld
      ? {
          wins: wld.wins,
          losses: wld.losses,
          draws: wld.draws,
          noContests: history.filter((h) => h.result === 'NC').length || null,
          koTkoWins: koW,
          submissionWins: subW,
          decisionWins,
          koTkoLosses: koL,
          submissionLosses: subL,
        }
      : null,
    history: history.sort((x, y) => y.date.getTime() - x.date.getTime()),
  };
  const videos = (p.videos ?? []).map((v) => parseEspnVideo(v)).filter((v): v is NormalizedVideo => v !== null);
  return { profile, videos };
}

const CoreStatsSchema = z.object({
  splits: z.object({
    categories: z.array(
      z.object({ stats: z.array(z.object({ name: z.string(), value: z.number().nullish() })) }),
    ),
  }),
});

/** ESPN career stats. Fields ESPN does not provide stay null (never estimated). */
export function parseAthleteStats(json: unknown): NormalizedFighterStats | null {
  const p = CoreStatsSchema.safeParse(json);
  if (!p.success) return null;
  const all = p.data.splits.categories.flatMap((c) => c.stats);
  const get = (n: string) => {
    const v = all.find((s) => s.name === n)?.value;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  const ko = get('koPercentage') ?? get('tkoPercentage');
  return {
    sigStrikesLandedPerMin: get('strikeLPM'),
    sigStrikeAccuracy: get('strikeAccuracy'),
    sigStrikesAbsorbedPerMin: null,
    sigStrikeDefense: null,
    takedownAvg: get('takedownAvg'),
    takedownAccuracy: get('takedownAccuracy'),
    takedownDefense: null,
    submissionAvg: get('submissionAvg'),
    koPercentage: ko,
    decisionPercentage: get('decisionPercentage'),
  };
}

/* ----------------------------- news ----------------------------- */

const EspnNewsSchema = z.object({
  articles: z.array(
    z.object({
      id: z.union([z.number(), z.string()]).nullish(),
      type: z.string().nullish(),
      headline: z.string(),
      description: z.string().nullish(),
      published: z.string(),
      byline: z.string().nullish(),
      images: z.array(z.object({ url: z.string().nullish(), type: z.string().nullish() })).nullish(),
      links: z.object({ web: z.object({ href: z.string().nullish() }).nullish() }).nullish(),
      categories: z
        .array(z.object({ type: z.string().nullish(), athleteId: z.number().nullish(), eventId: z.number().nullish() }))
        .nullish(),
    }),
  ),
});

export function parseEspnNews(json: unknown): NormalizedNewsArticle[] {
  const p = EspnNewsSchema.parse(json);
  return p.articles
    .filter((a) => a.links?.web?.href && a.type !== 'Media')
    .map((a) => ({
      sourceId: 'espn-news',
      externalId: a.id != null ? String(a.id) : null,
      url: a.links!.web!.href!,
      headline: stripHtml(a.headline),
      summary: a.description ? stripHtml(a.description) : null,
      imageUrl: a.images?.find((i) => i.url)?.url ?? null,
      author: a.byline ?? null,
      publishedAt: new Date(a.published),
      athleteExternalIds: (a.categories ?? []).filter((c) => c.athleteId).map((c) => String(c.athleteId)),
      eventExternalIds: (a.categories ?? []).filter((c) => c.eventId).map((c) => String(c.eventId)),
    }));
}
