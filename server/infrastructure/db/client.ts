import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

import * as schema from './schema.js';

export type Database = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Neon's HTTP driver is stateless (one fetch per query, no connection pool
 * to manage), which is what makes it safe to call fresh in every serverless
 * invocation without the "too many connections" problem a normal Postgres
 * driver would hit here.
 */
export function createDatabase(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not configured.');
  return drizzle(neon(url), { schema });
}
