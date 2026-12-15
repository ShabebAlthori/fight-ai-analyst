/**
 * CLI: run synchronization jobs.
 *   npm run sync                      # all due jobs
 *   npm run sync -- --force           # all jobs regardless of schedule
 *   npm run sync -- seasons cards     # specific jobs (forced)
 *   npm run sync -- --backfill 2018   # load season listings from 2018 and upgrade cards
 *
 * With the embedded database (no DATABASE_URL), stop the dev server first or call
 * GET /api/cron/sync on the running server instead.
 */
import './load-env';
import { getDb, closeDb } from '../src/lib/db/client';
import { DEFAULT_ORDER, JOBS, runJobs, type JobName } from '../src/lib/sync/runner';
import { syncEventCards, selectBackfillEvents, syncSeasons } from '../src/lib/sync/jobs';

async function main() {
  const args = process.argv.slice(2);
  const db = await getDb();
  const bf = args.indexOf('--backfill');
  if (bf >= 0) {
    const from = Number(args[bf + 1]);
    const to = new Date().getUTCFullYear();
    for (let y = to; y >= from; y--) {
      const r = await syncSeasons(db, [y]);
      console.log(`season ${y}: ${r.items} events`);
    }
    const max = Number(process.env.BACKFILL_CARD_LIMIT || 60);
    const ids = await selectBackfillEvents(db, max);
    const r = await syncEventCards(db, ids, 'backfill-cards');
    console.log(`full cards: ${r.items}/${ids.length}`);
  } else {
    const names = args.filter((a) => (JOBS as readonly string[]).includes(a)) as JobName[];
    const force = args.includes('--force') || names.length > 0;
    const res = await runJobs(db, names.length ? names : DEFAULT_ORDER, { force });
    console.log(JSON.stringify(res.results, null, 2));
  }
  await closeDb();
}

main().catch(async (e) => {
  console.error(e);
  await closeDb().catch(() => {});
  process.exit(1);
});
