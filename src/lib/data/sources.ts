import 'server-only';
import { count, desc, eq } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';

export async function listSources() {
  const db = await getDb();
  return db.select().from(s.dataSources);
}

export async function sourceStatus(id: string) {
  const db = await getDb();
  return db.query.dataSources.findFirst({ where: eq(s.dataSources.id, id) });
}

export async function recentSyncRuns(limit = 25) {
  const db = await getDb();
  return db.select().from(s.syncLogs).orderBy(desc(s.syncLogs.startedAt)).limit(limit);
}

export async function coverageCounts() {
  const db = await getDb();
  const [[e], [f], [r]] = await Promise.all([
    db.select({ n: count() }).from(s.events),
    db.select({ n: count() }).from(s.fighters),
    db.select({ n: count() }).from(s.fightResults),
  ]);
  return { events: e.n, fighters: f.n, results: r.n };
}

/** True when no event has been synced yet (first run in progress). */
export async function isEmptyDatabase() {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(s.events);
  return n === 0;
}
