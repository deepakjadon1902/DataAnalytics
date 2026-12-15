import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import dotenv from 'dotenv';

if (!process.argv.slice(2).includes('--authorize-production-migration')) {
  console.error('Production migration requires --authorize-production-migration; no migration was started.');
  process.exit(2);
}

let connection;
try {
  const scriptDirectory = dirname(fileURLToPath(import.meta.url));
  const envPath = resolve(scriptDirectory, '../.env.neon');
  const values = dotenv.parse(readFileSync(envPath));
  connection = new URL(values.DATABASE_MIGRATION_URL);
  if (!['postgres:', 'postgresql:'].includes(connection.protocol)
    || decodeURIComponent(connection.username) !== 'schema_migrator'
    || decodeURIComponent(connection.pathname.replace(/^\//, '')) !== 'neondb'
    || !connection.hostname.toLowerCase().endsWith('.ap-southeast-1.aws.neon.tech')
    || connection.hostname.toLowerCase().includes('-pooler.')
    || connection.searchParams.getAll('sslmode').length !== 1
    || connection.searchParams.get('sslmode') !== 'require'
    || connection.searchParams.getAll('channel_binding').length !== 1
    || connection.searchParams.get('channel_binding') !== 'require') {
    throw new Error('Migration connection validation failed.');
  }
} catch {
  console.error('A valid direct Singapore Neon migration connection is unavailable; no migration was started.');
  process.exit(2);
}

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const backendDirectory = resolve(scriptDirectory, '..');
const childEnvironment = { ...process.env, DATABASE_MIGRATION_URL: connection.toString() };
for (const name of ['DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'ETL_DATABASE_URL', 'DATABASE_INSPECTION_URL']) {
  delete childEnvironment[name];
}
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const child = spawn(npm, ['run', 'db:migrate', '--', '--target=production', '--authorize-production-migration'], {
  cwd: backendDirectory,
  env: childEnvironment,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
child.on('error', () => {
  console.error('The migration runner could not start; verify Node.js and npm are installed.');
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) process.exitCode = 1;
  else process.exitCode = code ?? 1;
});
