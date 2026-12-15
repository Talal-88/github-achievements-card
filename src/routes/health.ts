import { Hono } from 'hono';
import { VERSION } from '../version.js';

/** A cheap liveness check for uptime monitors and deploy checks. It is never cached. */
export const health = new Hono().get('/health', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json({ status: 'ok', version: VERSION });
});
