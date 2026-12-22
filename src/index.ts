import { Hono } from 'hono';
import { except } from 'hono/combine';
import { createFinderCaches } from './finder/find.js';
import { clientFromEnv } from './github/client.js';
import { notFound, onError } from './lib/errors.js';
import { card } from './routes/card.js';
import { health } from './routes/health.js';
import { issues } from './routes/issues.js';
import { pageHeaders, pages } from './routes/pages.js';
import { staticFiles } from './routes/static.js';

/**
 * The app. Vercel finds this file and serves its default export as a function,
 * and src/dev.ts serves the same app locally.
 */
const app = new Hono();

// Security headers for every answer except the card, which sends its own policy for an SVG. The
// pages set the same headers again, which changes nothing.
app.use('*', except('/api/card', pageHeaders));

app.route('/', health);
app.route('/', staticFiles);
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
