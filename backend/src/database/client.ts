import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { applyPGliteMigrations, applyPostgresMigrations } from './migrations.js';

export interface SqlClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

let database: Promise<SqlClient> | undefined;
let embedded: PGlite | undefined;
let pool: Pool | undefined;

export async function getDatabase(): Promise<SqlClient> {
  database ??= initialize();
  return database;
}

async function initialize(): Promise<SqlClient> {
  if (process.env.DATABASE_URL) {
    const production = process.env.NODE_ENV === 'production';
    const databaseUrl = new URL(process.env.DATABASE_URL);
    const tlsConfigured = databaseUrl.searchParams.has('sslmode');
    const channelBindingConfigured = databaseUrl.searchParams.get('channel_binding') === 'require';
    if (production) {
      // node-postgres merges a connection string after explicit config values.
      // Remove its URL SSL shorthand so the strict TLS options below cannot
      // be replaced by the parser's empty SSL object.
      for (const parameter of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'channel_binding']) {
        databaseUrl.searchParams.delete(parameter);
      }
    }
    pool = new Pool({
      connectionString: production ? databaseUrl.toString() : process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      enableChannelBinding: production || channelBindingConfigured,
      ...(production || tlsConfigured ? { ssl: { rejectUnauthorized: true } } : {}),
    });
    if (process.env.NODE_ENV !== 'production') {
      try {
        const connection = await pool.connect();
        try {
          await applyPostgresMigrations(connection);
        } finally {
          connection.release();
        }
      } catch (error) {
        const failedPool = pool;
        pool = undefined;
        await failedPool.end();
        throw error;
      }
    }
    return { query: async <T>(text: string, params: unknown[] = []) => {
      const result = await pool!.query(text, params);
      return { rows: result.rows as T[] };
    } };
  }
  const path = resolve(process.env.LOCAL_DATABASE_PATH || './data/postgres');
  await mkdir(path, { recursive: true });
  embedded = new PGlite(path);
  await embedded.waitReady;
  await embedded.exec("SET work_mem='64MB'; SET jit=off;");
  await applyPGliteMigrations(embedded);
  // PGlite is an embedded, single-connection database.  Its query method is
  // not safe to call concurrently: the dashboard intentionally fans out
  // several reads with Promise.all, and overlapping reads can leave a relation
  // page truncated (or make the materialized analytical view appear empty).
  // Serialize application queries while keeping the same SqlClient contract.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    query: <T>(text: string, params: unknown[] = []) => {
      const run = queue.then(() => embedded!.query<T>(text, params));
      queue = run.then(() => undefined, () => undefined);
      return run;
    },
  } as SqlClient;
}

export async function getEmbeddedDatabase() {
  await getDatabase();
  return embedded;
}

export async function closeDatabase() {
  try {
    await embedded?.close();
  } finally {
    embedded = undefined;
    try {
      await pool?.end();
    } finally {
      pool = undefined;
      database = undefined;
    }
  }
}

export const databaseMode = () => process.env.DATABASE_URL ? 'Managed PostgreSQL' : 'Local PostgreSQL (PGlite)';
