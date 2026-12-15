export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const enabled = !['0', 'false', 'off', 'no'].includes((process.env.SYNC_INTERNAL_SCHEDULER ?? 'true').toLowerCase());
  if (!enabled) return;
  const { startScheduler } = await import('./lib/sync/scheduler');
  startScheduler();
}
