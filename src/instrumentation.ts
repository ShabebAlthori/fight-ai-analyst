export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Off by default on Vercel (serverless): there the sync runs through /api/cron/sync.
  const fallback = process.env.VERCEL ? 'false' : 'true';
  const enabled = !['0', 'false', 'off', 'no', ''].includes((process.env.SYNC_INTERNAL_SCHEDULER || fallback).toLowerCase());
  if (!enabled) return;
  const { startScheduler } = await import('./lib/sync/scheduler');
  startScheduler();
}
