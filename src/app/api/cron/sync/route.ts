import crypto from 'node:crypto';
import { after } from 'next/server';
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

/**
 * External scheduler entry point (Vercel Cron, GitHub Actions). Requires `Authorization: Bearer $CRON_SECRET`.
 * `?jobs=a,b` limits the jobs, `?force=1` ignores intervals, `?background=1` returns 202 and runs after the response.
 */
async function handle(req: Request) {
  if (!env.cronSecret) return error(503, 'cron_not_configured');
  if (!authorized(req)) return error(401, 'unauthorized');
  const url = new URL(req.url);
  const requested = (url.searchParams.get('jobs') ?? '').split(',').filter((j): j is JobName => (JOBS as readonly string[]).includes(j));
  const force = url.searchParams.get('force') === '1';
  const jobs = requested.length ? requested : DEFAULT_ORDER;
  const db = await getDb();
  if (url.searchParams.get('background') === '1') {
    // Answer at once and keep working after the response (still bounded by maxDuration), so a
    // scheduler such as GitHub Actions does not wait, and pay, for the whole run.
    after(async () => {
      const { results } = await runJobs(db, jobs, { force });
      const failed = Object.entries(results).filter(([, r]) => r && !r.ok);
      if (failed.length) console.warn('[sync] failures:', failed.map(([k, r]) => `${k}: ${r?.error}`).join(' | '));
    });
    return json({ accepted: true, jobs }, { status: 202 });
  }
  const res = await runJobs(db, jobs, { force });
  return json(res);
}

export const GET = handle;
export const POST = handle;
