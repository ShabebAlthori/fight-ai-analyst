/**
 * Job orchestration: decides which jobs are due, runs them one at a time (polite to upstream
 * providers and safe for the embedded database) and feeds change events to notifications.
 */
import { and, desc, eq, like } from 'drizzle-orm';
import type { DB } from '../db/client';
import * as s from '../db/schema';
import { env } from '../env';
import {
  relinkRankings,
  selectActiveEvents,
  selectBackfillEvents,
  selectLiveWindowEvents,
  syncEventCards,
  syncFighterProfiles,
  syncNews,
  syncRankings,
  syncSeasons,
  syncVideos,
  type JobResult,
} from './jobs';
import { generateNotifications, generateScheduledNotifications } from './notifications';

export const JOBS = ['seasons', 'cards', 'live', 'rankings', 'profiles', 'videos', 'news', 'backfill', 'notifications'] as const;
export type JobName = (typeof JOBS)[number];

const MIN = 60e3;
const INTERVALS: Record<JobName, number> = {
  seasons: 6 * 60 * MIN,
  cards: 60 * MIN,
  live: 2 * MIN,
  rankings: 12 * 60 * MIN,
  profiles: 2 * 60 * MIN,
  videos: 60 * MIN,
  news: 30 * MIN,
  backfill: 20 * MIN,
  notifications: 5 * MIN,
};

const g = globalThis as unknown as { __ufcSync?: { running: boolean; last: Partial<Record<JobName, number>> } };
const state = (g.__ufcSync ??= { running: false, last: {} });

async function runOne(db: DB, name: JobName): Promise<JobResult | null> {
  const year = new Date().getUTCFullYear();
  switch (name) {
    case 'seasons': {
      const r = await syncSeasons(db, [year, year + 1]);
      await generateNotifications(db, r.changes ?? []);
      return r;
    }
    case 'cards': {
      const r = await syncEventCards(db, await selectActiveEvents(db), 'event-cards');
      await generateNotifications(db, r.changes ?? []);
      return r;
    }
    case 'live': {
      const ids = await selectLiveWindowEvents(db);
      if (!ids.length) return { items: 0 };
      const r = await syncEventCards(db, ids, 'live');
      await generateNotifications(db, r.changes ?? []);
      return r;
    }
    case 'rankings': {
      const r = await syncRankings(db);
      await relinkRankings(db);
      return r;
    }
    case 'profiles':
      return syncFighterProfiles(db, 40);
    case 'videos':
      // The keyless RSS feed is disallowed by youtube.com/robots.txt, so videos need the Data API.
      if (!env.youtubeApiKey) return { items: 0, message: 'skipped: YOUTUBE_API_KEY is not set' };
      return syncVideos(db, env.youtubeChannelIds, env.youtubeApiKey);
    case 'news': {
      const rs = await syncNews(db);
      return { items: rs.reduce((n, r) => n + r.items, 0) };
    }
    case 'backfill': {
      // 1) season listings back to SYNC_HISTORY_FROM_YEAR, one missing year per run
      for (let y = year - 1; y >= env.historyFromYear; y--) {
        const done = await db.query.syncLogs.findFirst({
          where: and(eq(s.syncLogs.job, `seasons:${y}`), eq(s.syncLogs.status, 'success')),
        });
        if (!done) return syncSeasons(db, [y]);
      }
      // 2) upgrade historical events to full cards, a few per run
      return syncEventCards(db, await selectBackfillEvents(db, 8), 'backfill-cards');
    }
    case 'notifications':
      return { items: await generateScheduledNotifications(db) };
  }
}

async function lastSuccess(db: DB, name: JobName): Promise<number> {
  if (state.last[name]) return state.last[name]!;
  const jobLike: Record<JobName, string> = {
    seasons: 'seasons:%,%',
    cards: 'event-cards',
    live: 'live',
    rankings: 'rankings',
    profiles: 'fighter-profiles',
    videos: 'videos',
    news: 'news',
    backfill: 'backfill-cards',
    notifications: '__none__',
  };
  const row = await db.query.syncLogs.findFirst({
    where: and(like(s.syncLogs.job, jobLike[name]), eq(s.syncLogs.status, 'success')),
    orderBy: desc(s.syncLogs.startedAt),
  });
  const t = row?.startedAt?.getTime() ?? 0;
  state.last[name] = t;
  return t;
}

export async function runJobs(db: DB, names: readonly JobName[], opts: { force?: boolean } = {}) {
  if (state.running) return { skipped: true as const, results: {} };
  state.running = true;
  const results: Partial<Record<JobName, { ok: boolean; items?: number; error?: string }>> = {};
  try {
    for (const name of names) {
      const due = opts.force || Date.now() - (await lastSuccess(db, name)) >= INTERVALS[name];
      if (!due) continue;
      try {
        const r = await runOne(db, name);
        state.last[name] = Date.now();
        results[name] = { ok: true, items: r?.items };
      } catch (e) {
        // Retry no sooner than a fifth of the interval after a failure.
        state.last[name] = Date.now() - INTERVALS[name] * 0.8;
        results[name] = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    }
  } finally {
    state.running = false;
  }
  return { skipped: false as const, results };
}

export function isSyncRunning() {
  return state.running;
}

/** Order used for a first run on an empty database and for the scheduler. */
export const DEFAULT_ORDER: JobName[] = ['seasons', 'live', 'cards', 'rankings', 'news', 'videos', 'profiles', 'notifications', 'backfill'];
