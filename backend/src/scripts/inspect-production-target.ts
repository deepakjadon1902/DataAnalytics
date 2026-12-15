import 'dotenv/config';
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { inspectTargetObjects } from '../database/target-inspection.js';

export function validateInspectionUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_INSPECTION_URL must be a valid PostgreSQL URL.');
  }

  const hostname = url.hostname.toLowerCase();
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !hostname.endsWith('.neon.tech')) {
    throw new Error('DATABASE_INSPECTION_URL must point to the existing Neon project.');
  }
  if (hostname.includes('-pooler.')) {
    throw new Error('Read-only target inspection requires the Neon direct endpoint.');
  }
  if (!hostname.includes('.ap-southeast-1.aws.neon.tech')) {
    throw new Error('The Neon endpoint must be in the approved Singapore region.');
  }
  if (url.searchParams.getAll('sslmode').length !== 1
    || !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode') || '')) {
    throw new Error('DATABASE_INSPECTION_URL must require TLS certificate verification.');
  }
  if (url.searchParams.getAll('channel_binding').length !== 1
    || url.searchParams.get('channel_binding') !== 'require') {
    throw new Error('DATABASE_INSPECTION_URL must require TLS channel binding.');
  }
  return url;
}

export function hasVerifiedTlsTransport(stream: { encrypted?: boolean; authorized?: boolean }): boolean {
  return stream.encrypted === true && stream.authorized === true;
}

async function inspectTarget(value: string) {
  const url = validateInspectionUrl(value);
  for (const parameter of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'channel_binding']) {
    url.searchParams.delete(parameter);
  }

  const client = new Client({
    connectionString: url.toString(),
    application_name: 'ecommerce-intelligence-read-only-inspector',
    connectionTimeoutMillis: 15_000,
    statement_timeout: 15_000,
    enableChannelBinding: true,
    ssl: { rejectUnauthorized: true },
  });
  let transactionStarted = false;

  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    transactionStarted = true;

    const server = await client.query<{ database: string; version: string; role: string }>(
      'SELECT current_database() AS database, current_setting(\'server_version\') AS version, current_user AS role',
    );
    // Neon terminates the client TLS connection at its proxy, so the compute's
    // pg_stat_ssl row can report false even when the client socket is encrypted.
    // Verify the actual node-postgres TLS socket and its certificate instead.
    const tlsStream = client.connection.stream as typeof client.connection.stream & {
      encrypted?: boolean;
      authorized?: boolean;
    };
    if (!hasVerifiedTlsTransport(tlsStream)) throw new Error('TLS connection verification failed.');

    const inspection = await inspectTargetObjects(client);

    console.info(JSON.stringify({
      connected: true,
      database: server.rows[0]?.database,
      serverVersion: server.rows[0]?.version,
      authenticatedRole: server.rows[0]?.role,
      region: 'Singapore (ap-southeast-1 endpoint)',
      tlsVerified: true,
      schemas: inspection.schemas,
      userObjects: inspection.objects,
      largeObjectCount: inspection.largeObjectCount,
      targetLooksEmpty: inspection.looksEmpty,
      branchVerification: 'The direct PostgreSQL endpoint does not expose its Neon branch label. Confirm the linked project and branch in the Neon CLI context or Console before any write.',
    }, null, 2));

    if (!inspection.looksEmpty) {
      console.error('Unexpected database objects were found. No schema or data changes were made; stop and review the target.');
      process.exitCode = 2;
    }
  } finally {
    if (transactionStarted) await client.query('ROLLBACK').catch(() => undefined);
    await client.end().catch(() => undefined);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const localNeonEnvironment = loadDotenv({ path: resolve(process.cwd(), '.env.neon') });
  const connectionString = process.env.DATABASE_INSPECTION_URL
    ?? localNeonEnvironment.parsed?.DATABASE_URL_UNPOOLED
    ?? process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    console.error('Set DATABASE_INSPECTION_URL or keep a Neon direct URL in the private .env.neon file. No database was contacted.');
    process.exitCode = 1;
  } else {
    try {
      await inspectTarget(connectionString);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;
      console.error(`Read-only database inspection failed${code ? ` (error ${code})` : ''}. No schema or data changes were made.`);
      process.exitCode = 1;
    }
  }
}
