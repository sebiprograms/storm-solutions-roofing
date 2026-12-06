import { createPostgresLeadDatabase, migrateLeadDatabase } from '../src/lib/leads/database';

try {
  process.loadEnvFile('.env.local');
} catch (error) {
  if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
}

async function main() {
  if (!process.env.DATABASE_URL)
    throw new Error('Set DATABASE_URL in the secure environment before running the migration.');
  const database = await createPostgresLeadDatabase(
    process.env.DATABASE_URL,
    process.env.DATABASE_SSL_CA,
  );
  try {
    await migrateLeadDatabase(database);
    console.log('Lead database migration completed.');
  } finally {
    await database.close();
  }
}

main().catch(() => {
  console.error(
    'Lead database migration failed. Check the database connection and migration permissions.',
  );
  process.exitCode = 1;
});
