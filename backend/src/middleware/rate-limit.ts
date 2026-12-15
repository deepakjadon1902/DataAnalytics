import type { RequestHandler } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedClients?: number;
}

interface ClientWindow {
  startedAt: number;
  count: number;
}

const rateLimitBody = {
  success: false,
  error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait before trying again.' },
};

export function createRateLimit(options: RateLimitOptions): RequestHandler {
  const maxTrackedClients = options.maxTrackedClients ?? 10_000;
  const windows = new Map<string, ClientWindow>();
  let requestsSinceCleanup = 0;

  return (request, response, next) => {
    const now = Date.now();
    const clientIp = request.ip || request.socket.remoteAddress || 'unknown';
    let key = clientIp;
    let window = windows.get(key);

    if (!window && windows.size >= maxTrackedClients) {
      key = '__rate_limit_overflow__';
      window = windows.get(key);
    }

    if (!window || now >= window.startedAt + options.windowMs) {
      window = { startedAt: now, count: 0 };
      windows.set(key, window);
    }

    window.count += 1;
    const remaining = Math.max(0, options.maxRequests - window.count);
    const secondsUntilReset = Math.max(1, Math.ceil((window.startedAt + options.windowMs - now) / 1_000));
    response.setHeader('RateLimit-Limit', String(options.maxRequests));
    response.setHeader('RateLimit-Remaining', String(remaining));
    response.setHeader('RateLimit-Reset', String(Math.ceil((window.startedAt + options.windowMs) / 1_000)));

    if (window.count > options.maxRequests) {
      response.setHeader('Retry-After', String(secondsUntilReset));
      response.status(429).json(rateLimitBody);
      return;
    }

    requestsSinceCleanup += 1;
    if (requestsSinceCleanup >= 256) {
      requestsSinceCleanup = 0;
      for (const [client, entry] of windows) {
        if (now >= entry.startedAt + options.windowMs) windows.delete(client);
      }
    }

    next();
  };
}
