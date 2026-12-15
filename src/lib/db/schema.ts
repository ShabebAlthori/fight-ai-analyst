/**
 * UFC HUB database schema (PostgreSQL dialect).
 *
 * The same schema runs on:
 *  - PGlite (embedded Postgres, zero-config local development), and
 *  - any PostgreSQL server, e.g. Supabase (production) via DATABASE_URL.
 *
 * Every sports record keeps `source` + `externalId` so that several providers can feed the
 * same normalized model and duplicates are rejected by unique constraints.
 */
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/* ------------------------------------------------------------------ */
/* Data provenance                                                     */
/* ------------------------------------------------------------------ */

export const dataSources = pgTable('data_sources', {
  id: text('id').primaryKey(), // e.g. 'espn', 'wikipedia', 'youtube', 'mmafighting'
  name: text('name').notNull(),
  homepage: text('homepage').notNull(),
  kind: text('kind').notNull(), // 'events' | 'rankings' | 'videos' | 'news' | ...
  isOfficial: boolean('is_official').notNull().default(false),
  licenseNote: text('license_note'),
  lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastError: text('last_error'),
});

export const syncLogs = pgTable(
  'sync_logs',
  {
    id: serial('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => dataSources.id),
    job: text('job').notNull(),
    status: text('status').notNull(), // 'running' | 'success' | 'partial' | 'error'
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    itemsUpserted: integer('items_upserted').notNull().default(0),
    message: text('message'),
  },
  (t) => [index('sync_logs_job_idx').on(t.job, t.startedAt)],
);

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

export const weightDivisions = pgTable('weight_divisions', {
  id: text('id').primaryKey(), // slug, e.g. 'lightweight', 'womens-strawweight'
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  limitLbs: integer('limit_lbs'),
  gender: text('gender').notNull(), // 'male' | 'female'
  sortOrder: integer('sort_order').notNull(),
});

export const venues = pgTable(
  'venues',
  {
    id: serial('id').primaryKey(),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    name: text('name').notNull(),
    city: text('city'),
    state: text('state'),
    country: text('country'),
  },
  (t) => [uniqueIndex('venues_source_ext_uq').on(t.source, t.externalId)],
);

/* ------------------------------------------------------------------ */
/* Events, fights, results                                             */
/* ------------------------------------------------------------------ */

export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    shortName: text('short_name'),
    searchText: text('search_text').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    // 'scheduled' | 'live' | 'completed' | 'cancelled' | 'postponed'
    status: text('status').notNull(),
    venueId: integer('venue_id').references(() => venues.id),
    posterUrl: text('poster_url'),
    broadcast: text('broadcast'),
    sourceUrl: text('source_url'),
    // 'basic' (season listing only) | 'full' (card segments, stats, decision types)
    detailLevel: text('detail_level').notNull().default('basic'),
    sourceUpdatedAt: timestamp('source_updated_at', { withTimezone: true }),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('events_source_ext_uq').on(t.source, t.externalId),
    uniqueIndex('events_slug_uq').on(t.slug),
    index('events_starts_at_idx').on(t.startsAt),
    index('events_status_idx').on(t.status),
  ],
);

export const fighters = pgTable(
  'fighters',
  {
    id: serial('id').primaryKey(),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    slug: text('slug').notNull(),
    fullName: text('full_name').notNull(),
    firstName: text('first_name'),
    lastName: text('last_name'),
    nickname: text('nickname'),
    searchName: text('search_name').notNull(), // lower-cased, diacritics stripped
    country: text('country'),
    countryCode: text('country_code'), // ISO-3166 alpha-2 when it could be resolved
    flagUrl: text('flag_url'),
    headshotUrl: text('headshot_url'),
    bodyImageUrl: text('body_image_url'),
    birthDate: date('birth_date'),
    heightIn: real('height_in'),
    reachIn: real('reach_in'),
    weightLbs: real('weight_lbs'),
    stance: text('stance'),
    weightDivisionId: text('weight_division_id').references(() => weightDivisions.id),
    gender: text('gender'),
    association: text('association'),
    fightingStyle: text('fighting_style'),
    active: boolean('active'),
    sourceUrl: text('source_url'),
    profileSyncedAt: timestamp('profile_synced_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('fighters_source_ext_uq').on(t.source, t.externalId),
    uniqueIndex('fighters_slug_uq').on(t.slug),
    index('fighters_search_idx').on(t.searchName),
    index('fighters_division_idx').on(t.weightDivisionId),
  ],
);

export const fighterRecords = pgTable('fighter_records', {
  fighterId: integer('fighter_id')
    .primaryKey()
    .references(() => fighters.id, { onDelete: 'cascade' }),
  wins: integer('wins').notNull(),
  losses: integer('losses').notNull(),
  draws: integer('draws').notNull().default(0),
  noContests: integer('no_contests'),
  koTkoWins: integer('ko_tko_wins'),
  submissionWins: integer('submission_wins'),
  decisionWins: integer('decision_wins'),
  koTkoLosses: integer('ko_tko_losses'),
  submissionLosses: integer('submission_losses'),
  source: text('source').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Career statistics. Every column is nullable: we only store what the source provides. */
export const fighterStats = pgTable('fighter_stats', {
  fighterId: integer('fighter_id')
    .primaryKey()
    .references(() => fighters.id, { onDelete: 'cascade' }),
  sigStrikesLandedPerMin: real('sig_strikes_landed_per_min'),
  sigStrikeAccuracy: real('sig_strike_accuracy'),
  sigStrikesAbsorbedPerMin: real('sig_strikes_absorbed_per_min'),
  sigStrikeDefense: real('sig_strike_defense'),
  takedownAvg: real('takedown_avg'),
  takedownAccuracy: real('takedown_accuracy'),
  takedownDefense: real('takedown_defense'),
  submissionAvg: real('submission_avg'),
  koPercentage: real('ko_percentage'),
  decisionPercentage: real('decision_percentage'),
  source: text('source').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Complete professional history as reported by the profile source (includes non-UFC bouts). */
export const fighterHistory = pgTable(
  'fighter_history',
  {
    id: serial('id').primaryKey(),
    fighterId: integer('fighter_id')
      .notNull()
      .references(() => fighters.id, { onDelete: 'cascade' }),
    externalFightId: text('external_fight_id').notNull(),
    eventExternalId: text('event_external_id'),
    eventName: text('event_name').notNull(),
    league: text('league'),
    date: timestamp('date', { withTimezone: true }).notNull(),
    result: text('result'), // 'W' | 'L' | 'D' | 'NC' | null (upcoming)
    opponentExternalId: text('opponent_external_id'),
    opponentName: text('opponent_name'),
    method: text('method'),
    methodDetail: text('method_detail'),
    round: integer('round'),
    time: text('time'),
    titleFight: boolean('title_fight'),
  },
  (t) => [
    uniqueIndex('fighter_history_uq').on(t.fighterId, t.externalFightId),
    index('fighter_history_date_idx').on(t.fighterId, t.date),
  ],
);

export const fights = pgTable(
  'fights',
  {
    id: serial('id').primaryKey(),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    weightDivisionId: text('weight_division_id').references(() => weightDivisions.id),
    weightClassLabel: text('weight_class_label'),
    cardSegment: text('card_segment'), // 'main' | 'prelims' | 'early_prelims' | null
    boutOrder: integer('bout_order'), // 1 = main event (source ordering)
    isMainEvent: boolean('is_main_event').notNull().default(false),
    isTitleFight: boolean('is_title_fight').notNull().default(false),
    scheduledRounds: integer('scheduled_rounds'),
    // 'scheduled' | 'live' | 'completed' | 'cancelled' | 'postponed'
    status: text('status').notNull(),
    // How the bout is known: 'listed' = on the source's published card; 'official' / 'reported'
    // can be set by providers that expose that distinction.
    confirmation: text('confirmation').notNull().default('listed'),
    fighterAId: integer('fighter_a_id').references(() => fighters.id),
    fighterBId: integer('fighter_b_id').references(() => fighters.id),
    fighterARecord: text('fighter_a_record'),
    fighterBRecord: text('fighter_b_record'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    note: text('note'),
    liveRound: integer('live_round'),
    liveClock: text('live_clock'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('fights_source_ext_uq').on(t.source, t.externalId),
    index('fights_event_idx').on(t.eventId),
    index('fights_fighter_a_idx').on(t.fighterAId),
    index('fights_fighter_b_idx').on(t.fighterBId),
    index('fights_division_idx').on(t.weightDivisionId),
  ],
);

export const fightResults = pgTable(
  'fight_results',
  {
    fightId: integer('fight_id')
      .primaryKey()
      .references(() => fights.id, { onDelete: 'cascade' }),
    outcome: text('outcome').notNull(), // 'win' | 'draw' | 'no_contest'
    winnerId: integer('winner_id').references(() => fighters.id),
    loserId: integer('loser_id').references(() => fighters.id),
    // 'ko_tko' | 'submission' | 'decision_unanimous' | 'decision_split' | 'decision_majority'
    // | 'decision' (type unknown) | 'draw' | 'no_contest' | 'dq' | 'other'
    method: text('method').notNull(),
    methodDetail: text('method_detail'),
    round: integer('round'),
    time: text('time'),
    scorecards: jsonb('scorecards'),
    isOfficial: boolean('is_official').notNull().default(true),
    source: text('source').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('fight_results_method_idx').on(t.method), index('fight_results_winner_idx').on(t.winnerId)],
);

export const fightStatistics = pgTable(
  'fight_statistics',
  {
    id: serial('id').primaryKey(),
    fightId: integer('fight_id')
      .notNull()
      .references(() => fights.id, { onDelete: 'cascade' }),
    fighterId: integer('fighter_id')
      .notNull()
      .references(() => fighters.id, { onDelete: 'cascade' }),
    knockdowns: integer('knockdowns'),
    sigStrikesLanded: integer('sig_strikes_landed'),
    sigStrikesAttempted: integer('sig_strikes_attempted'),
    totalStrikesLanded: integer('total_strikes_landed'),
    totalStrikesAttempted: integer('total_strikes_attempted'),
    headLanded: integer('head_landed'),
    headAttempted: integer('head_attempted'),
    bodyLanded: integer('body_landed'),
    bodyAttempted: integer('body_attempted'),
    legLanded: integer('leg_landed'),
    legAttempted: integer('leg_attempted'),
    takedownsLanded: integer('takedowns_landed'),
    takedownsAttempted: integer('takedowns_attempted'),
    submissionAttempts: integer('submission_attempts'),
    controlSeconds: integer('control_seconds'),
    source: text('source').notNull(),
  },
  (t) => [uniqueIndex('fight_statistics_uq').on(t.fightId, t.fighterId)],
);

/* ------------------------------------------------------------------ */
/* Rankings                                                            */
/* ------------------------------------------------------------------ */

export const rankingSnapshots = pgTable(
  'ranking_snapshots',
  {
    id: serial('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => dataSources.id),
    releasedOn: date('released_on'),
    releaseNote: text('release_note'),
    contentHash: text('content_hash').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('ranking_snapshots_hash_uq').on(t.sourceId, t.contentHash)],
);

export const rankings = pgTable(
  'rankings',
  {
    id: serial('id').primaryKey(),
    snapshotId: integer('snapshot_id')
      .notNull()
      .references(() => rankingSnapshots.id, { onDelete: 'cascade' }),
    divisionKey: text('division_key').notNull(), // weight division id or 'mens-p4p' / 'womens-p4p'
    rank: integer('rank').notNull(), // 0 = champion
    isChampion: boolean('is_champion').notNull().default(false),
    isInterimChampion: boolean('is_interim_champion').notNull().default(false),
    fighterName: text('fighter_name').notNull(),
    fighterId: integer('fighter_id').references(() => fighters.id),
    record: text('record'),
    movement: text('movement'), // 'up' | 'down' | 'steady' | 'new' | null
    movementBy: integer('movement_by'),
    previousRank: integer('previous_rank'),
    countryName: text('country_name'),
    divisionLabel: text('division_label'),
  },
  (t) => [
    uniqueIndex('rankings_snapshot_div_rank_uq').on(t.snapshotId, t.divisionKey, t.rank, t.fighterName),
    index('rankings_fighter_idx').on(t.fighterId),
  ],
);

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

export const videos = pgTable(
  'videos',
  {
    id: serial('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => dataSources.id),
    provider: text('provider').notNull(), // 'youtube' | 'espn'
    externalId: text('external_id').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    thumbnailUrl: text('thumbnail_url'),
    url: text('url').notNull(),
    embedUrl: text('embed_url'), // only set when the provider permits embedding
    channelName: text('channel_name'),
    isOfficial: boolean('is_official').notNull().default(false),
    category: text('category').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    durationSeconds: integer('duration_seconds'),
    eventId: integer('event_id').references(() => events.id, { onDelete: 'set null' }),
    searchText: text('search_text').notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('videos_provider_ext_uq').on(t.provider, t.externalId),
    index('videos_published_idx').on(t.publishedAt),
    index('videos_category_idx').on(t.category),
  ],
);

export const videoFighters = pgTable(
  'video_fighters',
  {
    videoId: integer('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    fighterId: integer('fighter_id')
      .notNull()
      .references(() => fighters.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.fighterId] })],
);

export const newsArticles = pgTable(
  'news_articles',
  {
    id: serial('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => dataSources.id),
    externalId: text('external_id'),
    url: text('url').notNull(),
    headline: text('headline').notNull(),
    summary: text('summary'),
    imageUrl: text('image_url'),
    author: text('author'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    category: text('category').notNull(),
    // 'official' (from the promotion itself) | 'confirmed' (media citing official confirmation)
    // | 'report' (media report, not officially confirmed)
    confirmation: text('confirmation').notNull(),
    language: text('language').notNull().default('en'),
    searchText: text('search_text').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('news_url_uq').on(t.url), index('news_published_idx').on(t.publishedAt)],
);

export const newsFighters = pgTable(
  'news_fighters',
  {
    articleId: integer('article_id')
      .notNull()
      .references(() => newsArticles.id, { onDelete: 'cascade' }),
    fighterId: integer('fighter_id')
      .notNull()
      .references(() => fighters.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.fighterId] })],
);

export const newsEvents = pgTable(
  'news_events',
  {
    articleId: integer('article_id')
      .notNull()
      .references(() => newsArticles.id, { onDelete: 'cascade' }),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.eventId] })],
);

/* ------------------------------------------------------------------ */
/* Users & personalization                                             */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(), // 'guest' | 'account'
    authUserId: text('auth_user_id'), // Supabase auth user id when signed in
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_auth_uq').on(t.authUserId)],
);

export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull().default('en'),
  timeZone: text('time_zone').notNull().default('Asia/Riyadh'),
  favoriteDivisions: text('favorite_divisions')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  notifyEventReminders: boolean('notify_event_reminders').notNull().default(false),
  notifyFavoriteFighterBookings: boolean('notify_favorite_fighter_bookings').notNull().default(false),
  notifyCancellations: boolean('notify_cancellations').notNull().default(false),
  notifyResults: boolean('notify_results').notNull().default(false),
  notifyAnnouncements: boolean('notify_announcements').notNull().default(false),
  browserNotifications: boolean('browser_notifications').notNull().default(false),
  reminderLeadHours: integer('reminder_lead_hours').notNull().default(24),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Favorite fighters and saved events / fights. */
export const favorites = pgTable(
  'favorites',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(), // 'fighter' | 'event' | 'fight'
    entityId: integer('entity_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.entityType, t.entityId] })],
);

/** Fights the user intends to watch. */
export const watchlist = pgTable(
  'watchlist',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fightId: integer('fight_id')
      .notNull()
      .references(() => fights.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.fightId] })],
);

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fighterId: integer('fighter_id')
      .notNull()
      .references(() => fighters.id, { onDelete: 'cascade' }),
    viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.fighterId] })],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'event_reminder' | 'new_fight' | 'cancellation' | 'result' | 'announcement'
    dedupeKey: text('dedupe_key').notNull(),
    params: jsonb('params').notNull(),
    href: text('href'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('notifications_dedupe_uq').on(t.userId, t.dedupeKey),
    index('notifications_user_idx').on(t.userId, t.createdAt),
  ],
);

/** Cache of AI analyses so identical inputs are not re-billed. */
export const aiAnalyses = pgTable(
  'ai_analyses',
  {
    id: serial('id').primaryKey(),
    fightId: integer('fight_id').references(() => fights.id, { onDelete: 'cascade' }),
    fighterAId: integer('fighter_a_id').notNull(),
    fighterBId: integer('fighter_b_id').notNull(),
    locale: text('locale').notNull(),
    model: text('model').notNull(),
    inputHash: text('input_hash').notNull(),
    output: jsonb('output').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('ai_analyses_hash_uq').on(t.inputHash, t.locale, t.model)],
);

/* ------------------------------------------------------------------ */
/* Relations (for typed relational queries)                            */
/* ------------------------------------------------------------------ */

export const eventsRelations = relations(events, ({ one, many }) => ({
  venue: one(venues, { fields: [events.venueId], references: [venues.id] }),
  fights: many(fights),
  videos: many(videos),
}));

export const fightsRelations = relations(fights, ({ one, many }) => ({
  event: one(events, { fields: [fights.eventId], references: [events.id] }),
  fighterA: one(fighters, { fields: [fights.fighterAId], references: [fighters.id], relationName: 'fighterA' }),
  fighterB: one(fighters, { fields: [fights.fighterBId], references: [fighters.id], relationName: 'fighterB' }),
  result: one(fightResults, { fields: [fights.id], references: [fightResults.fightId] }),
  stats: many(fightStatistics),
}));

export const fightResultsRelations = relations(fightResults, ({ one }) => ({
  fight: one(fights, { fields: [fightResults.fightId], references: [fights.id] }),
}));

export const fightStatisticsRelations = relations(fightStatistics, ({ one }) => ({
  fight: one(fights, { fields: [fightStatistics.fightId], references: [fights.id] }),
}));

export const fightersRelations = relations(fighters, ({ one, many }) => ({
  record: one(fighterRecords, { fields: [fighters.id], references: [fighterRecords.fighterId] }),
  stats: one(fighterStats, { fields: [fighters.id], references: [fighterStats.fighterId] }),
  history: many(fighterHistory),
  fightsAsA: many(fights, { relationName: 'fighterA' }),
  fightsAsB: many(fights, { relationName: 'fighterB' }),
}));

export const fighterRecordsRelations = relations(fighterRecords, ({ one }) => ({
  fighter: one(fighters, { fields: [fighterRecords.fighterId], references: [fighters.id] }),
}));
export const fighterStatsRelations = relations(fighterStats, ({ one }) => ({
  fighter: one(fighters, { fields: [fighterStats.fighterId], references: [fighters.id] }),
}));
export const fighterHistoryRelations = relations(fighterHistory, ({ one }) => ({
  fighter: one(fighters, { fields: [fighterHistory.fighterId], references: [fighters.id] }),
}));

export const videosRelations = relations(videos, ({ one }) => ({
  event: one(events, { fields: [videos.eventId], references: [events.id] }),
}));
