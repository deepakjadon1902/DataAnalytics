import { Router } from 'express';
import { getHealth, getLiveness } from '../controllers/health.controller.js';

export const apiRouter = Router();
apiRouter.get('/health', getHealth);
apiRouter.get('/health/live', getLiveness);
