import crypto from 'node:crypto';
import { getDb } from '@/lib/db/client';
import { env } from '@/lib/env';
import { DEFAULT_ORDER, JOBS, runJobs, type JobName } from '@/lib/sync/runner';
import { error, json } from '@/lib/api';

export const maxDuration = 300;

function authorized(req: Request) {
  if (!env.cronSecret) return false;
  const h = req.headers.get('authorization') ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const a = Buffer.from(token);
  const b = Buffer.from(env.cronSecret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** External scheduler entry point (e.g. Vercel Cron). Requires `Authorization: Bearer $CRON_SECRET`. */
async function handle(req: Request) {
  if (!env.cronSecret) return error(503, 'cron_not_configured');
  if (!authorized(req)) return error(401, 'unauthorized');
  const url = new URL(req.url);
  const requested = (url.searchParams.get('jobs') ?? '').split(',').filter((j): j is JobName => (JOBS as readonly string[]).includes(j));
  const force = url.searchParams.get('force') === '1';
  const db = await getDb();
  const res = await runJobs(db, requested.length ? requested : DEFAULT_ORDER, { force });
  return json(res);
}

export const GET = handle;
export const POST = handle;
