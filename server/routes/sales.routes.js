import { Router } from 'express';
import { salesController } from '../controllers/sales.controller.js';

export function salesRoutes(repository) {
  const router = Router();
  router.get('/', salesController(repository));
  return router;
}
