import { Hono } from 'hono';
import { createFinderCaches } from './finder/find.js';
import { clientFromEnv } from './github/client.js';
import { notFound, onError } from './lib/errors.js';
import { card } from './routes/card.js';
import { health } from './routes/health.js';
import { issues } from './routes/issues.js';
import { pages } from './routes/pages.js';

/**
 * The app. Vercel finds this file and serves its default export as a function,
 * and src/dev.ts serves the same app locally.
 */
const app = new Hono();

app.route('/', health);
const github = clientFromEnv();
app.route('/', card(github));
// The API and the pages share grades and languages, so either one fills the cache for the other.
const caches = createFinderCaches();
const now = () => Date.now();
app.route('/', issues(github, now, caches));
app.route('/', pages(github, now, caches));
app.notFound(notFound);
app.onError(onError);

export default app;
