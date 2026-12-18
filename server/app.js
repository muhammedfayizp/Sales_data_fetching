import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { root } from './config/env.js';
import { salesRoutes } from './routes/sales.routes.js';

export function createApp(repository, { serveClient = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/sales', salesRoutes(repository));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  const dist = path.join(root, 'dist');
  if (serveClient && existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.send('Sales API running. Run npm run build for the dashboard.'));
  }
  app.use((error, _req, res, _next) => {
    console.error('Request failed:', error.code || error.name);
    res.status(500).json({ error: 'A database or server error occurred.' });
  });
  return app;
}
