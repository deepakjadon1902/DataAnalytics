import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/database/client.js', () => ({ getDatabase: vi.fn() }));

import { getDatabase } from '../src/database/client.js';
import { createApp } from '../src/app.js';

const frontendUrl = 'http://localhost:8081';
const app = createApp({ frontendUrl, logging: false });
const limitedApp = createApp({ frontendUrl, logging: false, rateLimitMaxRequests: 1 });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getDatabase).mockResolvedValue({
    query: vi.fn().mockResolvedValue({ rows: [{ ready: 1 }] }),
  } as never);
});

describe('API starter', () => {
  it('serves database readiness without exposing database details', async () => {
    const response = await request(app).get('/api/health').expect(200);

    expect(response.body).toMatchObject({
      success: true,
      data: { status: 'ready', service: 'ecommerce-intelligence-api' },
    });
    expect(Number.isNaN(Date.parse(response.body.data.timestamp))).toBe(false);
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a safe not-ready response when the database query fails', async () => {
    vi.mocked(getDatabase).mockResolvedValueOnce({
      query: vi.fn().mockRejectedValue(new Error('sensitive connection detail')),
    } as never);

    const response = await request(app).get('/api/health').expect(503);

    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_READY', message: 'The service is temporarily unavailable.' },
    });
    expect(JSON.stringify(response.body)).not.toContain('sensitive connection detail');
  });

  it('provides a lightweight liveness response without querying the database', async () => {
    const response = await request(app).get('/api/health/live').expect(200);

    expect(response.body.data.status).toBe('alive');
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it('allows the configured frontend origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', frontendUrl)
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe(frontendUrl);
  });

  it('does not grant CORS access to another origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).not.toBe('https://untrusted.example');
  });

  it('returns a structured 404 for unknown endpoints', async () => {
    const response = await request(app).get('/api/missing').expect(404);

    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'The requested endpoint does not exist.' },
    });
  });

  it('returns a structured error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{invalid')
      .expect(400);

    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('returns a structured error for oversized request bodies', async () => {
    const response = await request(app)
      .post('/api/health')
      .send({ payload: 'a'.repeat(110000) })
      .expect(413);

    expect(response.body.error.code).toBe('BODY_TOO_LARGE');
  });

  it('rate limits API requests while leaving health probes available', async () => {
    await request(limitedApp).get('/api/health').expect(200);
    await request(limitedApp).get('/api/health/live').expect(200);
    await request(limitedApp).get('/api/missing').expect(404);

    const response = await request(limitedApp).get('/api/missing').expect(429);
    expect(response.headers['retry-after']).toBeDefined();
    expect(response.body.error.code).toBe('RATE_LIMITED');
  });
});
