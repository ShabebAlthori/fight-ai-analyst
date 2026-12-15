/** In-process scheduler for self-hosted deployments (started from instrumentation.ts). */
import { getDb } from '../db/client';
import { DEFAULT_ORDER, runJobs } from './runner';

const g = globalThis as unknown as { __ufcScheduler?: NodeJS.Timeout };

export function startScheduler() {
  if (g.__ufcScheduler) return;
  const tick = async () => {
    try {
      const db = await getDb();
      const { results } = await runJobs(db, DEFAULT_ORDER);
      const failed = Object.entries(results).filter(([, r]) => r && !r.ok);
      if (failed.length) console.warn('[sync] failures:', failed.map(([k, r]) => `${k}: ${r?.error}`).join(' | '));
    } catch (e) {
      console.error('[sync] scheduler tick failed', e);
    }
  };
  setTimeout(tick, 3000);
  g.__ufcScheduler = setInterval(tick, 60_000);
  g.__ufcScheduler.unref?.();
  console.log('[sync] internal scheduler started');
}
