/**
 * Idempotent writers from normalized provider data into the database.
 * Unique (source, external_id) constraints provide duplicate detection; COALESCE keeps richer
 * values when a later, sparser payload omits them.
 */
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import type { DB } from '../db/client';
import * as s from '../db/schema';
import { normalizeName, slugify } from '../text';
import type {
  NormalizedEvent,
  NormalizedFight,
  NormalizedFighterProfile,
  NormalizedFighterRef,
  NormalizedFighterStats,
  NormalizedVenue,
} from '../providers/types';

export type ChangeEvent =
  | { type: 'fight_added'; fightId: number; eventId: number }
  | { type: 'fight_cancelled'; fightId: number; eventId: number }
  | { type: 'fight_postponed'; fightId: number; eventId: number }
  | { type: 'result_added'; fightId: number; eventId: number };

const keepFor = (table: string) => (col: string) => sql.raw(`coalesce(excluded.${col}, ${table}.${col})`);

export async function upsertVenue(db: DB, v: NormalizedVenue): Promise<number> {
  const keep = keepFor('venues');
  const [row] = await db
    .insert(s.venues)
    .values(v)
    .onConflictDoUpdate({
      target: [s.venues.source, s.venues.externalId],
      set: { name: v.name, city: keep('city'), state: keep('state'), country: keep('country') },
    })
    .returning({ id: s.venues.id });
  return row.id;
}

export function fighterSlug(name: string, externalId: string) {
  return `${slugify(name)}-${externalId}`;
}

export async function upsertFighterRef(db: DB, f: NormalizedFighterRef): Promise<number> {
  const keep = keepFor('fighters');
  const values = {
    source: f.source,
    externalId: f.externalId,
    slug: fighterSlug(f.fullName, f.externalId),
    fullName: f.fullName,
    firstName: f.firstName ?? null,
    lastName: f.lastName ?? null,
    nickname: f.nickname ?? null,
    searchName: normalizeName(`${f.fullName} ${f.nickname ?? ''}`),
    country: f.country ?? null,
    countryCode: f.countryCode ?? null,
    flagUrl: f.flagUrl ?? null,
    headshotUrl: f.headshotUrl ?? null,
    bodyImageUrl: f.bodyImageUrl ?? null,
    heightIn: f.heightIn ?? null,
    reachIn: f.reachIn ?? null,
    weightLbs: f.weightLbs ?? null,
    stance: f.stance ?? null,
    weightDivisionId: f.divisionId ?? null,
    gender: f.gender ?? null,
    sourceUrl: f.sourceUrl ?? null,
  };
  const [row] = await db
    .insert(s.fighters)
    .values(values)
    .onConflictDoUpdate({
      target: [s.fighters.source, s.fighters.externalId],
      set: {
        fullName: values.fullName,
        firstName: keep('first_name'),
        lastName: keep('last_name'),
        nickname: keep('nickname'),
        searchName: sql.raw(`case when excluded.nickname is null then ${'fighters.search_name'} else excluded.search_name end`),
        country: keep('country'),
        countryCode: keep('country_code'),
        flagUrl: keep('flag_url'),
        headshotUrl: keep('headshot_url'),
        bodyImageUrl: keep('body_image_url'),
        heightIn: keep('height_in'),
        reachIn: keep('reach_in'),
        weightLbs: keep('weight_lbs'),
        stance: keep('stance'),
        weightDivisionId: keep('weight_division_id'),
        gender: keep('gender'),
        sourceUrl: keep('source_url'),
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: s.fighters.id });
  return row.id;
}

async function upsertFight(
  db: DB,
  eventId: number,
  f: NormalizedFight,
  full: boolean,
  changes: ChangeEvent[],
): Promise<number> {
  const keep = keepFor('fights');
  const aId = await upsertFighterRef(db, f.fighterA);
  const bId = await upsertFighterRef(db, f.fighterB);
  const existing = await db.query.fights.findFirst({
    where: and(eq(s.fights.source, f.source), eq(s.fights.externalId, f.externalId)),
    columns: { id: true, status: true },
  });
  const values = {
    source: f.source,
    externalId: f.externalId,
    eventId,
    weightDivisionId: f.divisionId,
    weightClassLabel: f.weightClassLabel,
    cardSegment: f.cardSegment,
    boutOrder: f.boutOrder,
    isMainEvent: f.isMainEvent,
    isTitleFight: f.isTitleFight,
    scheduledRounds: f.scheduledRounds,
    status: f.status,
    fighterAId: aId,
    fighterBId: bId,
    fighterARecord: f.fighterARecord,
    fighterBRecord: f.fighterBRecord,
    scheduledAt: f.scheduledAt,
    note: f.note,
    liveRound: f.liveRound,
    liveClock: f.liveClock,
  };
  const [row] = await db
    .insert(s.fights)
    .values(values)
    .onConflictDoUpdate({
      target: [s.fights.source, s.fights.externalId],
      set: {
        eventId,
        weightDivisionId: keep('weight_division_id'),
        weightClassLabel: keep('weight_class_label'),
        cardSegment: full ? values.cardSegment : keep('card_segment'),
        boutOrder: full ? values.boutOrder : keep('bout_order'),
        isMainEvent: full ? values.isMainEvent : sql`fights.is_main_event or excluded.is_main_event`,
        isTitleFight: sql`fights.is_title_fight or excluded.is_title_fight`,
        scheduledRounds: keep('scheduled_rounds'),
        status: values.status,
        fighterAId: aId,
        fighterBId: bId,
        fighterARecord: keep('fighter_a_record'),
        fighterBRecord: keep('fighter_b_record'),
        scheduledAt: keep('scheduled_at'),
        note: full ? values.note : keep('note'),
        liveRound: values.liveRound,
        liveClock: values.liveClock,
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: s.fights.id });
  const fightId = row.id;

  if (!existing && f.status === 'scheduled') changes.push({ type: 'fight_added', fightId, eventId });
  if (existing && existing.status !== f.status) {
    if (f.status === 'cancelled') changes.push({ type: 'fight_cancelled', fightId, eventId });
    if (f.status === 'postponed') changes.push({ type: 'fight_postponed', fightId, eventId });
  }

  if (f.result) {
    const r = f.result;
    const winnerId = r.winnerExternalId ? (r.winnerExternalId === f.fighterA.externalId ? aId : bId) : null;
    const loserId = r.loserExternalId ? (r.loserExternalId === f.fighterA.externalId ? aId : bId) : null;
    const rv = {
      fightId,
      outcome: r.outcome,
      winnerId,
      loserId,
      method: r.method,
      methodDetail: r.methodDetail,
      round: r.round,
      time: r.time,
      scorecards: r.scorecards,
      isOfficial: r.isOfficial,
      source: f.source,
    };
    const had = await db.query.fightResults.findFirst({ where: eq(s.fightResults.fightId, fightId), columns: { fightId: true } });
    if (full) {
      await db
        .insert(s.fightResults)
        .values(rv)
        .onConflictDoUpdate({ target: s.fightResults.fightId, set: { ...rv, updatedAt: sql`now()` } });
    } else {
      await db.insert(s.fightResults).values(rv).onConflictDoNothing();
    }
    if (!had) changes.push({ type: 'result_added', fightId, eventId });
  }

  if (f.stats) {
    for (const [fighterId, st] of [
      [aId, f.stats.a],
      [bId, f.stats.b],
    ] as const) {
      if (!st) continue;
      const sv = { fightId, fighterId, source: f.source, ...st };
      await db
        .insert(s.fightStatistics)
        .values(sv)
        .onConflictDoUpdate({ target: [s.fightStatistics.fightId, s.fightStatistics.fighterId], set: sv });
    }
  }
  return fightId;
}

export function eventSlug(name: string, externalId: string) {
  return `${slugify(name)}-${externalId}`;
}

/** Upserts one event and its bouts. Returns change events for the notification engine. */
export async function upsertEvent(db: DB, e: NormalizedEvent): Promise<{ eventId: number; changes: ChangeEvent[] }> {
  const keep = keepFor('events');
  const changes: ChangeEvent[] = [];
  const venueId = e.venue ? await upsertVenue(db, e.venue) : null;
  const existing = await db.query.events.findFirst({
    where: and(eq(s.events.source, e.source), eq(s.events.externalId, e.externalId)),
    columns: { id: true, detailLevel: true },
  });
  const full = e.detailLevel === 'full';
  const values = {
    source: e.source,
    externalId: e.externalId,
    slug: eventSlug(e.name, e.externalId),
    name: e.name,
    shortName: e.shortName,
    searchText: normalizeName(`${e.name} ${e.shortName ?? ''} ${e.venue?.name ?? ''} ${e.venue?.city ?? ''} ${e.venue?.country ?? ''}`),
    startsAt: e.startsAt,
    status: e.status,
    venueId,
    broadcast: e.broadcast,
    sourceUrl: e.sourceUrl,
    detailLevel: e.detailLevel,
    sourceUpdatedAt: e.sourceUpdatedAt,
    lastSyncedAt: new Date(),
  };
  const [row] = await db
    .insert(s.events)
    .values(values)
    .onConflictDoUpdate({
      target: [s.events.source, s.events.externalId],
      set: {
        name: values.name,
        slug: values.slug,
        shortName: values.shortName,
        searchText: values.searchText,
        startsAt: values.startsAt,
        status: values.status,
        venueId: sql`coalesce(excluded.venue_id, events.venue_id)`,
        broadcast: keep('broadcast'),
        sourceUrl: keep('source_url'),
        detailLevel: full ? 'full' : sql`events.detail_level`,
        sourceUpdatedAt: keep('source_updated_at'),
        lastSyncedAt: values.lastSyncedAt,
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: s.events.id });
  const eventId = row.id;

  // A season listing must not overwrite the richer card of an event we already hold in full.
  const skipFights = !full && existing?.detailLevel === 'full';
  if (!skipFights) {
    const ids: number[] = [];
    for (const f of e.fights) ids.push(await upsertFight(db, eventId, f, full, changes));
    // Bouts that disappeared from a full card of an upcoming event were removed by the source.
    if (full && e.status === 'scheduled' && ids.length) {
      const removed = await db
        .update(s.fights)
        .set({ status: 'cancelled', note: 'removed_from_card', updatedAt: new Date() })
        .where(and(eq(s.fights.eventId, eventId), notInArray(s.fights.id, ids), inArray(s.fights.status, ['scheduled'])))
        .returning({ id: s.fights.id });
      for (const r of removed) changes.push({ type: 'fight_cancelled', fightId: r.id, eventId });
    }
  }
  return { eventId, changes };
}

export async function saveFighterProfile(db: DB, p: NormalizedFighterProfile, stats: NormalizedFighterStats | null) {
  const id = await upsertFighterRef(db, p);
  await db
    .update(s.fighters)
    .set({
      birthDate: p.birthDate,
      association: p.association,
      fightingStyle: p.fightingStyle,
      active: p.active,
      nickname: p.nickname ?? undefined,
      searchName: normalizeName(`${p.fullName} ${p.nickname ?? ''}`),
      profileSyncedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(s.fighters.id, id));
  if (p.record) {
    const rv = { fighterId: id, source: p.source, ...p.record };
    await db
      .insert(s.fighterRecords)
      .values(rv)
      .onConflictDoUpdate({ target: s.fighterRecords.fighterId, set: { ...rv, updatedAt: new Date() } });
  }
  if (stats && Object.values(stats).some((v) => v !== null)) {
    const sv = { fighterId: id, source: p.source, ...stats };
    await db
      .insert(s.fighterStats)
      .values(sv)
      .onConflictDoUpdate({ target: s.fighterStats.fighterId, set: { ...sv, updatedAt: new Date() } });
  }
  for (const h of p.history) {
    const hv = { fighterId: id, ...h };
    await db
      .insert(s.fighterHistory)
      .values(hv)
      .onConflictDoUpdate({ target: [s.fighterHistory.fighterId, s.fighterHistory.externalFightId], set: hv });
  }
  return id;
}
