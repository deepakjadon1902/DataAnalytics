import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import dotenv from 'dotenv';

const args = process.argv.slice(2);
if (!args.includes('--target=production') || !args.includes('--authorize-production-import')) {
  console.error('Production ETL requires --target=production and --authorize-production-import; no import was started.');
  process.exit(2);
}

let connection;
try {
  const scriptDirectory = dirname(fileURLToPath(import.meta.url));
  const envPath = resolve(scriptDirectory, '../.env.neon');
  const values = dotenv.parse(readFileSync(envPath));
  connection = new URL(values.ETL_DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(connection.protocol)
    || decodeURIComponent(connection.username) !== 'etl_loader'
    || decodeURIComponent(connection.pathname.replace(/^\//, '')) !== 'neondb'
    || !connection.hostname.toLowerCase().endsWith('.ap-southeast-1.aws.neon.tech')
    || connection.hostname.toLowerCase().includes('-pooler.')
    || connection.searchParams.getAll('sslmode').length !== 1
    || connection.searchParams.get('sslmode') !== 'require'
    || connection.searchParams.getAll('channel_binding').length !== 1
    || connection.searchParams.get('channel_binding') !== 'require') {
    throw new Error('ETL connection validation failed.');
  }
} catch {
  console.error('A valid direct Singapore Neon ETL connection is unavailable; no import was started.');
  process.exit(2);
}

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const analyticsDirectory = resolve(scriptDirectory, '../analytics');
const childEnvironment = { ...process.env, ETL_DATABASE_URL: connection.toString(), ETL_TARGET: 'production' };
for (const name of ['DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'DATABASE_MIGRATION_URL', 'DATABASE_INSPECTION_URL']) {
  delete childEnvironment[name];
}
const venvPython = resolve(analyticsDirectory, '.venv', process.platform === 'win32'
  ? 'Scripts/python.exe' : 'bin/python');
const hasProjectPython = existsSync(venvPython);
const executable = hasProjectPython ? venvPython : (process.platform === 'win32' ? 'uv.exe' : 'uv');
const executableArgs = hasProjectPython ? ['pipeline.py', ...args] : ['run', 'python', 'pipeline.py', ...args];
const child = spawn(executable, executableArgs, {
  cwd: analyticsDirectory,
  env: childEnvironment,
  stdio: 'inherit',
});
child.on('error', () => {
  console.error('The ETL runner could not start; verify the project Python environment or uv is available.');
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) process.exitCode = 1;
  else process.exitCode = code ?? 1;
});
