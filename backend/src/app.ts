import cors from 'cors';
import express from 'express';
import { apiRouter } from './routes/index.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { analyticsRouter } from './routes/analytics.routes.js';
import helmet from 'helmet';
import { createRateLimit } from './middleware/rate-limit.js';

interface AppOptions {
  frontendUrl: string;
  logging?: boolean;
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
  trustProxyHops?: number;
}

export function createApp({
  frontendUrl,
  logging = true,
  rateLimitWindowMs = 60_000,
  rateLimitMaxRequests = 120,
  trustProxyHops = 0,
}: AppOptions) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyHops);
  app.use(helmet());
  const origins = [frontendUrl];
  const parsedOrigin = new URL(frontendUrl);
  if (parsedOrigin.hostname === 'localhost') origins.push(frontendUrl.replace('localhost', '127.0.0.1'));
  app.use(cors({ origin: origins, methods: ['GET', 'POST'] }));
  if (logging) app.use(requestLogger);
  app.use(express.json({ limit: '100kb' }));
  const rateLimit = createRateLimit({ windowMs: rateLimitWindowMs, maxRequests: rateLimitMaxRequests });
  app.use('/api', (request, response, next) => {
    if (request.path === '/health' || request.path === '/health/live') {
      next();
      return;
    }
    rateLimit(request, response, next);
  });
  app.use('/api', apiRouter);
  app.use('/api', analyticsRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
