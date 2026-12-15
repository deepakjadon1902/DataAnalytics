import 'dotenv/config';
import { Client } from 'pg';
import { applyPostgresMigrations } from '../database/migrations.js';
import { inspectTargetObjects } from '../database/target-inspection.js';
import { applyProductionRoleGrants, verifyProductionRoleSetup } from '../database/production-role-grants.js';

const args = new Set(process.argv.slice(2));
const target = args.has('--target=production') ? 'production' : args.has('--target=staging') ? 'staging' : 'local';
const authorizedProduction = args.has('--authorize-production-migration');
const connectionString = process.env.DATABASE_MIGRATION_URL;

function validateConnection(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_MIGRATION_URL must be a valid PostgreSQL URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('DATABASE_MIGRATION_URL must point to PostgreSQL.');
  }
  const hostname = url.hostname.toLowerCase();
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  if (target === 'local' && !isLoopback) {
    throw new Error('A remote migration URL requires an explicit --target=staging or --target=production.');
  }
  if (!isLoopback && (url.searchParams.getAll('sslmode').length !== 1
    || !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode') || ''))) {
    throw new Error('Remote migration URLs must require PostgreSQL TLS with certificate verification.');
  }
  if (hostname.endsWith('.neon.tech')) {
    if (target === 'local') throw new Error('Neon migration targets require an explicit --target=staging or --target=production.');
    if (hostname.includes('-pooler.')) throw new Error('Schema migrations require the Neon direct endpoint, not the pooled endpoint.');
    if (!['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode') || '')
      || url.searchParams.getAll('channel_binding').length !== 1
      || url.searchParams.get('channel_binding') !== 'require') {
      throw new Error('Neon migration URLs must require TLS and channel binding.');
    }
    if (target === 'production' && !hostname.includes('.ap-southeast-1.aws.neon.tech')) {
      throw new Error('The production migration URL must use the approved Singapore Neon endpoint.');
    }
  } else if (target === 'production') {
    throw new Error('A production migration target must use a Neon PostgreSQL endpoint.');
  }
  if (target === 'production' && !authorizedProduction) {
    throw new Error('Production migrations require --authorize-production-migration. No database was contacted.');
  }
}

let client: Client | undefined;
try {
  if (!connectionString) throw new Error('DATABASE_MIGRATION_URL is required.');
  validateConnection(connectionString);
  const parsedUrl = new URL(connectionString);
  const neonConnection = parsedUrl.hostname.toLowerCase().endsWith('.neon.tech');
  if (neonConnection) {
    for (const parameter of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'channel_binding']) {
      parsedUrl.searchParams.delete(parameter);
    }
  }
  client = new Client({
    connectionString: parsedUrl.toString(),
    application_name: 'ecommerce-intelligence-migrator',
    connectionTimeoutMillis: 15_000,
    enableChannelBinding: true,
    ...(neonConnection ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  await client.connect();
  if (target === 'production') {
    await verifyProductionRoleSetup(client);
    await client.query('SELECT pg_advisory_lock($1, 1)', [731204]);
    try {
      await client.query('BEGIN READ ONLY');
      let inspection;
      try {
        inspection = await inspectTargetObjects(client);
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
      }
      if (!inspection.looksEmpty) {
        throw new Error('Production migration target contains existing schemas or objects. No migration was applied.');
      }
      console.info('Read-only production preflight found an empty target.');
      await applyPostgresMigrations(client);
      await applyProductionRoleGrants(client);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1, 1)', [731204]).catch(() => undefined);
    }
  } else {
    await applyPostgresMigrations(client);
  }
  console.info('Database schema is up to date.');
} catch (error) {
  if (error instanceof Error && error.message.startsWith('DATABASE_MIGRATION_URL')) {
    console.error(error.message);
  } else if (error instanceof Error && /No database was contacted\.$|must use|must require|must point|requires an explicit|requires --authorize|not the pooled|not use/i.test(error.message)) {
    console.error(error.message);
  } else {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;
    console.error(`Database migration failed${code ? ` (error ${code})` : ''}.`);
  }
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => undefined);
}
