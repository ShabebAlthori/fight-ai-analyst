/** Prints a summary of the database contents and recent sync runs (`npm run db:stats`). */
import './load-env';
import { sql } from 'drizzle-orm';
import { closeDb, getDb } from '../src/lib/db/client';

async function main() {
  const db = await getDb();
  const q = async (s: string) => (await db.execute(sql.raw(s))).rows;
  console.table(
    await q(`select (select count(*) from events) events, (select count(*) from fights) fights, (select count(*) from fighters) fighters,
      (select count(*) from fight_results) results, (select count(*) from fighter_stats) fighter_stats, (select count(*) from rankings) ranking_rows,
      (select count(*) from rankings where fighter_id is null) rankings_unlinked, (select count(*) from videos) videos, (select count(*) from news_articles) news`),
  );
  console.table(await q(`select id, name, starts_at, status, detail_level from events where starts_at > now() - interval '10 days' order by starts_at limit 8`));
  console.table(await q(`select id, source_id, job, status, items_upserted, left(coalesce(message,''), 80) as message, started_at from sync_logs order by id desc limit 12`));
  await closeDb();
}
main();
