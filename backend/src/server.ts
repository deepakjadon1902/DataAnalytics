import { createApp } from './app.js';
import { env } from './config/env.js';
import { ensureData } from './services/import.service.js';
import { closeDatabase } from './database/client.js';

try {
  await ensureData();
} catch {
  console.error('API startup checks failed. Verify the database configuration and imported dataset.');
  await closeDatabase().catch(() => undefined);
  process.exit(1);
}
const app = createApp({
  frontendUrl: env.FRONTEND_URL,
  rateLimitWindowMs: env.API_RATE_LIMIT_WINDOW_MS,
  rateLimitMaxRequests: env.API_RATE_LIMIT_MAX_REQUESTS,
  trustProxyHops: env.TRUST_PROXY_HOPS,
});
const server = app.listen(env.PORT, () => {
  console.info(`E-Commerce Intelligence API listening on port ${env.PORT}`);
});

server.on('error', (error) => {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'unknown';
  console.error(`Unable to start the API listener (error ${code}).`);
  process.exitCode = 1;
});

function shutdown() {
  server.close(async (error) => {
    await closeDatabase();
    if (error) {
      console.error('Unable to close the API:', error.message);
      process.exitCode = 1;
    }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
