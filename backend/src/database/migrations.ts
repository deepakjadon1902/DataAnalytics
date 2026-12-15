import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Client, PoolClient } from 'pg';
import type { PGlite } from '@electric-sql/pglite';

export interface SqlMigration {
  id: string;
  checksum: string;
  sql: string;
}

const migrationDirectory = fileURLToPath(new URL('./migrations/', import.meta.url));
const migrationTable = `CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

export async function loadSqlMigrations(): Promise<SqlMigration[]> {
  const initialSql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const migrations: SqlMigration[] = [{ id: '0001_initial_schema', sql: initialSql, checksum: checksum(initialSql) }];
  let filenames: string[];
  try {
    filenames = await readdir(migrationDirectory);
  } catch (error) {
    if (isMissingPath(error)) filenames = [];
    else throw error;
  }

  for (const filename of filenames.filter(name => name.endsWith('.sql')).sort()) {
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(filename)) {
      throw new Error(`Invalid SQL migration filename: ${filename}`);
    }
    if (filename.slice(0, 4) <= '0001') throw new Error(`Migration must follow the initial schema: ${filename}`);
    const sql = await readFile(new URL(`./migrations/${filename}`, import.meta.url), 'utf8');
    migrations.push({ id: filename.slice(0, -4), sql, checksum: checksum(sql) });
  }

  const ids = new Set<string>();
  for (const migration of migrations) {
    if (ids.has(migration.id)) throw new Error(`Duplicate SQL migration id: ${migration.id}`);
    ids.add(migration.id);
  }
  return migrations;
}

export async function applyPGliteMigrations(database: PGlite) {
  const migrations = await loadSqlMigrations();
  await database.exec(migrationTable);
  const applied = await database.query<{ id: string; checksum: string }>('SELECT id, checksum FROM schema_migrations');
  const appliedById = new Map(applied.rows.map(row => [row.id, row.checksum]));

  for (const migration of migrations) {
    const existing = appliedById.get(migration.id);
    if (existing) {
      if (existing !== migration.checksum) throw new Error(`Applied migration checksum changed: ${migration.id}`);
      continue;
    }
    await database.transaction(async transaction => {
      await transaction.exec(migration.sql);
      await transaction.query('INSERT INTO schema_migrations(id, checksum) VALUES($1, $2)', [migration.id, migration.checksum]);
    });
  }
}

export async function applyPostgresMigrations(client: PoolClient | Client) {
  const migrations = await loadSqlMigrations();
  const lockId = 731204;
  await client.query('SELECT pg_advisory_lock($1, 1)', [lockId]);
  try {
    await client.query(migrationTable);
    const applied = await client.query<{ id: string; checksum: string }>('SELECT id, checksum FROM schema_migrations');
    const appliedById = new Map(applied.rows.map(row => [row.id, row.checksum]));

    for (const migration of migrations) {
      const existing = appliedById.get(migration.id);
      if (existing) {
        if (existing !== migration.checksum) throw new Error(`Applied migration checksum changed: ${migration.id}`);
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations(id, checksum) VALUES($1, $2)', [migration.id, migration.checksum]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'unknown';
        throw new Error(`Migration ${migration.id} failed (database error ${code}).`);
      }
      appliedById.set(migration.id, migration.checksum);
      console.info(`Applied SQL migration ${migration.id}.`);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1, 1)', [lockId]).catch(() => undefined);
  }
}

function checksum(sql: string) {
  return createHash('sha256').update(sql).digest('hex');
}

function isMissingPath(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}
