import { describe, expect, it } from 'vitest';
import { parseEnvironment } from '../src/config/env.js';

describe('backend environment validation', () => {
  it('keeps local development defaults and normalizes a frontend origin', () => {
    expect(parseEnvironment({ NODE_ENV: 'development' })).toMatchObject({
      NODE_ENV: 'development',
      PORT: 5001,
      FRONTEND_URL: 'http://localhost:8081',
    });
    expect(parseEnvironment({ FRONTEND_URL: 'http://localhost:8081/' }).FRONTEND_URL).toBe('http://localhost:8081');
  });

  it('requires managed PostgreSQL and an HTTPS frontend origin in production', () => {
    expect(() => parseEnvironment({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL, FRONTEND_URL/);
    expect(() => parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/app?sslmode=require&channel_binding=require',
      FRONTEND_URL: 'http://localhost:8081',
      TRUST_PROXY_HOPS: '2',
    })).toThrow(/FRONTEND_URL/);
    expect(() => parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://localhost/app?sslmode=require&channel_binding=require',
      FRONTEND_URL: 'https://dashboard.example.test',
      TRUST_PROXY_HOPS: '2',
    })).toThrow(/DATABASE_URL/);
    expect(() => parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep-demo-pooler.us-east-1.aws.neon.tech/app?sslmode=require&channel_binding=require',
      FRONTEND_URL: 'https://dashboard.example.test',
      TRUST_PROXY_HOPS: '2',
    })).toThrow(/DATABASE_URL/);
    expect(parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/app?sslmode=require&channel_binding=require',
      FRONTEND_URL: 'https://dashboard.example.test',
      TRUST_PROXY_HOPS: '2',
    }).NODE_ENV).toBe('production');
    expect(() => parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/app',
      FRONTEND_URL: 'https://dashboard.example.test',
      TRUST_PROXY_HOPS: '2',
    })).toThrow(/DATABASE_URL/);
    expect(() => parseEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/app?sslmode=require&channel_binding=require',
      FRONTEND_URL: 'https://dashboard.example.test',
      TRUST_PROXY_HOPS: '0',
    })).toThrow(/TRUST_PROXY_HOPS/);
  });

  it('does not include database URL contents in validation errors', () => {
    const secretLikeValue = 'not-a-database-password';
    let message = '';
    try {
      parseEnvironment({ NODE_ENV: 'production', DATABASE_URL: secretLikeValue, TRUST_PROXY_HOPS: '2' });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toMatch(/DATABASE_URL/);
    expect(message).not.toContain(secretLikeValue);
  });

  it('provides dashboard-friendly rate limit defaults and rejects invalid limits', () => {
    expect(parseEnvironment({ NODE_ENV: 'development' })).toMatchObject({
      API_RATE_LIMIT_WINDOW_MS: 60_000,
      API_RATE_LIMIT_MAX_REQUESTS: 120,
      TRUST_PROXY_HOPS: 0,
    });
    expect(() => parseEnvironment({ API_RATE_LIMIT_WINDOW_MS: '100' })).toThrow(/API_RATE_LIMIT_WINDOW_MS/);
    expect(() => parseEnvironment({ API_RATE_LIMIT_MAX_REQUESTS: '0' })).toThrow(/API_RATE_LIMIT_MAX_REQUESTS/);
  });
});
