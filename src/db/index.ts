/**
 * PostgreSQL client. Supabase on Vercel, `DATABASE_URL` in local development.
 */
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { databaseConfig } from './supabase-connection';

// Lazy initialization to avoid build-time evaluation
let _db: NodePgDatabase<typeof schema> | null = null;

function getConnection() {
  if (!_db) {
    const pool = new Pool(databaseConfig());
    // Without a listener, an idle connection closed by the server would crash the process.
    pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
    _db = drizzle(pool, { schema });
  }
  return _db;
}

export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_, prop) {
    return (getConnection() as unknown as Record<string | symbol, unknown>)[prop];
  },
});

// Re-export schema for convenience
export * from './schema';

// Re-export operations
export * from './operations';
