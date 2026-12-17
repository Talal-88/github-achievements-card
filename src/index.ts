import { Hono } from 'hono';
import { clientFromEnv } from './github/client.js';
import { notFound, onError } from './lib/errors.js';
import { card } from './routes/card.js';
import { health } from './routes/health.js';
import { issues } from './routes/issues.js';

/**
 * The app. Vercel finds this file and serves its default export as a function,
 * and src/dev.ts serves the same app locally.
 */
const app = new Hono();

app.route('/', health);
const github = clientFromEnv();
app.route('/', card(github));
app.route('/', issues(github));
app.notFound(notFound);
app.onError(onError);

export default app;
