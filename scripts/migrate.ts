/** Applies database migrations and reference data (`npm run db:migrate`). */
import './load-env';
process.env.DB_AUTO_MIGRATE = 'true';
import('../src/lib/db/client').then(async ({ getDb, closeDb }) => {
  await getDb();
  console.log('Database migrated and seeded.');
  await closeDb();
});
