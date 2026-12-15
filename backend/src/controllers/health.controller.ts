import type { RequestHandler } from 'express';
import { getDatabase } from '../database/client.js';

const service = 'ecommerce-intelligence-api';

export const getHealth: RequestHandler = async (_request, response) => {
  try {
    const database = await getDatabase();
    await database.query('SELECT 1 AS ready');
    response.status(200).json({
      success: true,
      data: { status: 'ready', service, timestamp: new Date().toISOString() },
    });
  } catch {
    response.status(503).json({
      success: false,
      error: { code: 'NOT_READY', message: 'The service is temporarily unavailable.' },
    });
  }
};

export const getLiveness: RequestHandler = (_request, response) => {
  response.status(200).json({
    success: true,
    data: { status: 'alive', service, timestamp: new Date().toISOString() },
  });
};
