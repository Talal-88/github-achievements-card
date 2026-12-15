import { Hono } from 'hono';
import { notFound, onError } from './lib/errors.js';
import { health } from './routes/health.js';

/**
 * The app. Vercel finds this file and serves its default export as a function,
 * and src/dev.ts serves the same app locally.
 */
const app = new Hono();

app.route('/', health);
app.notFound(notFound);
app.onError(onError);

export default app;
