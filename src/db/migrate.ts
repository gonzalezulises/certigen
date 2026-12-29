/**
 * Database Migration Script
 * Run with: npx tsx src/db/migrate.ts
 *
 * Note: For production, use drizzle-kit push or drizzle-kit migrate
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

async function runMigrations() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  console.log('Starting database migration...');

  const db = drizzle(process.env.DATABASE_URL);

  try {
    await migrate(db, { migrationsFolder: './drizzle' });
    console.log('Migration completed successfully!');
    await db.$client.end();
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

runMigrations();
