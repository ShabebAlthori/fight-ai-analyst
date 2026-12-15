import { sql } from 'drizzle-orm';
import { DatabaseNotConfiguredError, getDb } from '@/lib/db/client';
import { listSources } from '@/lib/data/sources';
import { isSyncRunning } from '@/lib/sync/runner';
import { json } from '@/lib/api';

export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    const sources = await listSources();
    return json(
      {
        ok: true,
        syncRunning: isSyncRunning(),
        sources: sources.map((s) => ({ id: s.id, lastSuccessAt: s.lastSuccessAt, lastAttemptAt: s.lastAttemptAt, failing: Boolean(s.lastError && (!s.lastSuccessAt || (s.lastAttemptAt && s.lastAttemptAt > s.lastSuccessAt))) })),
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (e) {
    // A short reason code only: connection strings and driver messages are logged, never returned.
    const error = e instanceof DatabaseNotConfiguredError ? 'database_not_configured' : 'database_unavailable';
    console.error(`[health] ${error}:`, e instanceof Error ? e.message : e);
    return json({ ok: false, error }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
