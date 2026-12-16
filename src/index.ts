import { Hono } from 'hono';
import { clientFromEnv } from './github/client.js';
import { notFound, onError } from './lib/errors.js';
import { card } from './routes/card.js';
import { health } from './routes/health.js';

/**
 * The app. Vercel finds this file and serves its default export as a function,
 * and src/dev.ts serves the same app locally.
 */
const app = new Hono();

app.route('/', health);
app.route('/', card(clientFromEnv()));
app.notFound(notFound);
app.onError(onError);

export default app;
