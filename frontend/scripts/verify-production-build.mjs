import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const apiBase = process.env.VITE_API_BASE_URL?.trim();
if (!apiBase) throw new Error('VITE_API_BASE_URL is required for a Vercel production build.');

let apiUrl;
try {
  apiUrl = new URL(apiBase);
} catch {
  throw new Error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api.');
}
if (apiUrl.protocol !== 'https:' || !apiUrl.pathname.replace(/\/$/, '').endsWith('/api')
  || apiUrl.search || apiUrl.hash || apiUrl.username || apiUrl.password
  || ['localhost', '127.0.0.1', '::1'].includes(apiUrl.hostname.toLowerCase())) {
  throw new Error('VITE_API_BASE_URL must be a public HTTPS API URL ending in /api, without credentials or query parameters.');
}

if (process.argv.includes('--prebuild')) {
  console.info('Vercel API build configuration is valid.');
} else {
  async function scan(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await scan(path);
      else if (/\.(?:js|css|html|map|json)$/i.test(entry.name)) {
        const content = await readFile(path, 'utf8');
        if (/localhost|127\.0\.0\.1|postgres(?:ql)?:\/\//i.test(content)) {
          throw new Error(`Production asset contains a local host or database URL: ${entry.name}`);
        }
      }
    }
  }
  await scan('dist');
  console.info('Vercel production assets contain no local hosts or database URLs.');
}
