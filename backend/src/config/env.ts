import 'dotenv/config';
import { z } from 'zod';

const frontendOriginSchema = z.url().superRefine((value, context) => {
  const url = new URL(value);
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    context.addIssue({ code: 'custom', message: 'FRONTEND_URL must be an origin without a path or credentials.' });
  }
});

const isLoopbackHost = (hostname: string) => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname.toLowerCase());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  FRONTEND_URL: frontendOriginSchema.default('http://localhost:8081').transform(value => new URL(value).origin),
  DATABASE_URL: z.string().trim().optional(),
  API_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  API_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(120),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
}).superRefine((values, context) => {
  if (values.DATABASE_URL) {
    try {
      const databaseUrl = new URL(values.DATABASE_URL);
      if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol) || !databaseUrl.hostname) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'DATABASE_URL must point to a PostgreSQL server.' });
      } else if (values.NODE_ENV === 'production' && isLoopbackHost(databaseUrl.hostname)) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must point to a non-local PostgreSQL server.' });
      } else if (values.NODE_ENV === 'production' && !databaseUrl.hostname.toLowerCase().endsWith('.neon.tech')) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must use the Neon PostgreSQL endpoint.' });
      } else if (values.NODE_ENV === 'production' && !databaseUrl.hostname.toLowerCase().includes('-pooler.')) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must use the Neon pooled endpoint.' });
      } else if (values.NODE_ENV === 'production' && !databaseUrl.hostname.toLowerCase().includes('.ap-southeast-1.aws.neon.tech')) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must use the approved Singapore Neon region.' });
      } else if (values.NODE_ENV === 'production' && (databaseUrl.searchParams.getAll('sslmode').length !== 1
        || !['require', 'verify-ca', 'verify-full'].includes(databaseUrl.searchParams.get('sslmode') || ''))) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must require TLS with certificate verification.' });
      } else if (values.NODE_ENV === 'production' && (databaseUrl.searchParams.getAll('channel_binding').length !== 1
        || databaseUrl.searchParams.get('channel_binding') !== 'require')) {
        context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Production DATABASE_URL must require TLS channel binding.' });
      }
    } catch {
      context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'DATABASE_URL must be a valid PostgreSQL URL.' });
    }
  } else if (values.NODE_ENV === 'production') {
    context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'DATABASE_URL is required in production.' });
  }

  if (values.NODE_ENV === 'production') {
    const frontendUrl = new URL(values.FRONTEND_URL);
    if (frontendUrl.protocol !== 'https:' || isLoopbackHost(frontendUrl.hostname)) {
      context.addIssue({ code: 'custom', path: ['FRONTEND_URL'], message: 'Production FRONTEND_URL must be a public HTTPS origin.' });
    }
    if (values.TRUST_PROXY_HOPS < 1) {
      context.addIssue({ code: 'custom', path: ['TRUST_PROXY_HOPS'], message: 'Production TRUST_PROXY_HOPS must match the trusted hosting proxy chain.' });
    }
  }
});

export function parseEnvironment(source: NodeJS.ProcessEnv = process.env) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map(issue => issue.path.join('.')).filter(Boolean))].join(', ');
    throw new Error(`Invalid backend environment configuration: ${fields || 'configuration'}. Check deployment environment settings.`);
  }
  return result.data;
}

export const env = parseEnvironment();
