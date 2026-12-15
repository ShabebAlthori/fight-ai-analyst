import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { env, onVercel } from '../env';
import { seedReferenceData } from './seed';

export type DB = NodePgDatabase<typeof schema>;

type DbState = { ready: Promise<DB>; close: () => Promise<void> };

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('No database configured: set DATABASE_URL (or POSTGRES_URL) in the Vercel project settings, then redeploy.');
    this.name = 'DatabaseNotConfiguredError';
  }
}

const g = globalThis as unknown as { __ufcHubDb?: DbState };

/** Prevents two processes from opening the same embedded PGlite directory (which corrupts it). */
function acquirePgliteLock(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const lockFile = path.join(path.dirname(dir), `${path.basename(dir)}.lock`);
  if (fs.existsSync(lockFile)) {
    const pid = Number(fs.readFileSync(lockFile, 'utf8'));
    if (pid && pid !== process.pid) {
      let alive = false;
      try {
        process.kill(pid, 0);
        alive = true;
      } catch {
        alive = false;
      }
      if (alive) {
        throw new Error(
          `The embedded database at ${dir} is in use by process ${pid}. ` +
            'Stop the other process (e.g. the dev server) or trigger a sync through /api/cron/sync instead.',
        );
      }
    }
  }
  fs.writeFileSync(lockFile, String(process.pid));
  const release = () => {
    try {
      if (fs.existsSync(lockFile) && Number(fs.readFileSync(lockFile, 'utf8')) === process.pid) fs.unlinkSync(lockFile);
    } catch {
      /* ignore */
    }
  };
  process.once('exit', release);
  return release;
}

function create(): DbState {
  const migrationsFolder = path.join(/*turbopackIgnore: true*/ process.cwd(), 'drizzle');
  let closeFn: () => Promise<void> = async () => {};

  if (env.databaseUrl) {
    const ready = (async () => {
      const { Pool } = await import('pg');
      const { drizzle } = await import('drizzle-orm/node-postgres');
      const pool = new Pool({
        connectionString: env.databaseUrl,
        max: Number(process.env.DATABASE_POOL_MAX || 5),
        ssl: /sslmode=require|supabase\.co|supabase\.com/.test(env.databaseUrl) ? { rejectUnauthorized: false } : undefined,
      });
      closeFn = () => pool.end();
      const db = drizzle(pool, { schema });
      if (env.dbAutoMigrate) {
        const { migrate } = await import('drizzle-orm/node-postgres/migrator');
        await migrate(db, { migrationsFolder });
      }
      // On Vercel the build step (scripts/migrate.ts) migrates and seeds once per deployment,
      // so cold starts skip the reference-data upserts.
      if (env.dbAutoMigrate || !onVercel) await seedReferenceData(db);
      return db;
    })();
    return { ready, close: () => closeFn() };
  }

  if (onVercel) {
    // The embedded database needs a persistent disk, which Vercel functions do not have.
    const ready = Promise.reject(new DatabaseNotConfiguredError());
    ready.catch(() => {});
    return { ready, close: async () => {} };
  }

  const ready = (async () => {
    const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.pgliteDir);
    const release = acquirePgliteLock(dir);
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const client = new PGlite(dir);
    closeFn = async () => {
      await client.close();
      release();
    };
    await client.waitReady;
    const db = drizzle(client, { schema });
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db, { migrationsFolder });
    await seedReferenceData(db as unknown as DB);
    return db as unknown as DB;
  })();
  return { ready, close: () => closeFn() };
}

/** Returns the database once migrations and reference data are in place. */
export async function getDb(): Promise<DB> {
  if (!g.__ufcHubDb) g.__ufcHubDb = create();
  try {
    return await g.__ufcHubDb.ready;
  } catch (e) {
    g.__ufcHubDb = undefined; // allow a retry on the next call
    throw e;
  }
}

export async function closeDb() {
  if (g.__ufcHubDb) {
    const st = g.__ufcHubDb;
    g.__ufcHubDb = undefined;
    await st.ready.catch(() => {});
    await st.close();
  }
}

export { schema };
