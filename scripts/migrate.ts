/**
 * Applies database migrations and reference data (`npm run db:migrate`).
 *
 *   npm run db:migrate                     # migrate the configured database
 *   npm run db:migrate -- --if-database    # do nothing when no PostgreSQL URL is set (used by vercel-build)
 *
 * Uses the direct (non-pooled) connection when the hosting integration provides one, because
 * schema changes are best run outside a connection pooler.
 */
import './load-env';

const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING;
const url = direct || process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (process.argv.includes('--if-database') && !url) {
  console.log('No DATABASE_URL set: skipping migrations.');
  process.exit(0);
}
if (url) process.env.DATABASE_URL = url;
process.env.DB_AUTO_MIGRATE = 'true';

import('../src/lib/db/client')
  .then(async ({ getDb, closeDb }) => {
    await getDb();
    console.log('Database migrated and seeded.');
    await closeDb();
  })
  .catch((e) => {
    console.error('Migration failed:', e instanceof Error ? e.message : e);
    process.exit(1);
  });
