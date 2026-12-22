import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { createFinderCaches, type FinderCaches } from '../finder/find.js';
import { parseFinderRequest, runFinder, type FinderFailure } from '../finder/request.js';
import type { GitHubClient } from '../github/client.js';
import { ERROR_CACHE, ISSUES_CACHE, type CachePolicy } from '../lib/cache.js';
import { errorBody } from '../lib/errors.js';

export { DEFAULT_LIMIT, MAX_LIMIT } from '../finder/request.js';

/**
 * GET /api/issues?user=<login>&lang=<languages>&limit=<n> answers with open good first issue and
 * help wanted issues in the user's languages that are still free, as JSON.
 *
 * `lang` is up to 3 languages separated by commas, such as `lang=Go,Rust`. Without it, the
 * user's top 3 languages are searched. `limit` is from 1 to 30, and 10 by default. Issues from
 * repositories graded `unlikely` are left out, unless `all=true`.
 *
 * `github` returns the client to use, or null when the server has no token. `now` gives the
 * current time, so tests can fix it. `caches` keeps grades and languages between requests.
 */
export function issues(
  github: () => GitHubClient | null,
  now: () => number = () => Date.now(),
  caches: FinderCaches = createFinderCaches(),
): Hono {
  return new Hono().get('/api/issues', async (c) => {
    const request = parseFinderRequest(c.req.query('user') ?? '', (name) => c.req.query(name));
    if (!request.ok) {
      return fail(c, request.failure);
    }
    const outcome = await runFinder(github, request.value, now(), caches);
    return outcome.ok ? json(c, outcome.value, 200, ISSUES_CACHE) : fail(c, outcome.failure);
  });
}

function fail(c: Context, failure: FinderFailure): Response {
  const res = json(c, errorBody(failure.code, failure.message), failure.status, ERROR_CACHE);
  if (failure.retryAfterSeconds !== undefined) {
    res.headers.set('Retry-After', String(failure.retryAfterSeconds));
  }
  return res;
}

/** Sends JSON with its cache headers. */
function json(
  c: Context,
  body: unknown,
  status: ContentfulStatusCode,
  cache: CachePolicy,
): Response {
  return c.json(body, status, {
    'Cache-Control': cache.browser,
    'Vercel-CDN-Cache-Control': cache.cdn,
  });
}
