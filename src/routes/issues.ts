import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { createFinderCaches, findIssues, type FinderCaches } from '../finder/find.js';
import { TOP_LANGUAGE_COUNT } from '../finder/languages.js';
import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import { ERROR_CACHE, ISSUES_CACHE, type CachePolicy } from '../lib/cache.js';
import { errorBody, type ErrorCode } from '../lib/errors.js';
import { isValidLanguage, isValidLogin } from '../lib/validate.js';
import { truncate } from '../render/xml.js';

/** How many issues the answer lists when ?limit= is not given, and the most it can ask for. */
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 30;

const UNAVAILABLE = 'GitHub could not be reached. Please try again later.';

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
    const fail = (status: ContentfulStatusCode, code: ErrorCode, message: string): Response => {
      return json(c, errorBody(code, message), status, ERROR_CACHE);
    };

    const user = c.req.query('user') ?? '';
    if (!isValidLogin(user)) {
      const message =
        user === ''
          ? 'Add ?user= and a GitHub username to the address.'
          : `"${truncate(user, 20)}" is not a valid GitHub username.`;
      return fail(400, 'invalid_username', message);
    }
    const languages = parseLanguages(c.req.query('lang'));
    if (languages === null) {
      return fail(
        400,
        'invalid_language',
        `Give up to ${TOP_LANGUAGE_COUNT} language names separated by commas, such as lang=Go,Rust.`,
      );
    }
    const limit = parseLimit(c.req.query('limit'));
    if (limit === null) {
      return fail(400, 'invalid_limit', `The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
    }
    const all = c.req.query('all') ?? 'false';
    if (all !== 'true' && all !== 'false') {
      return fail(400, 'invalid_all', 'all must be true or false.');
    }

    const client = github();
    if (client === null) {
      console.error('GITHUB_TOKEN is not set, so the finder cannot reach GitHub.');
      return fail(502, 'upstream_error', UNAVAILABLE);
    }
    try {
      const result = await findIssues(client, user, {
        languages,
        limit,
        includeUnlikely: all === 'true',
        now: now(),
        caches,
      });
      return json(c, result, 200, ISSUES_CACHE);
    } catch (error) {
      if (!(error instanceof GitHubError)) {
        console.error(error);
        return fail(502, 'upstream_error', UNAVAILABLE);
      }
      switch (error.kind) {
        case 'not_found':
          return fail(404, 'user_not_found', `No GitHub user is called ${user}.`);
        case 'rate_limited': {
          console.warn(`GitHub rate limit: ${error.message}`);
          const res = fail(
            429,
            'rate_limited',
            "GitHub's rate limit was reached. Please try again later.",
          );
          if (error.retryAfterSeconds !== undefined) {
            res.headers.set('Retry-After', String(error.retryAfterSeconds));
          }
          return res;
        }
        case 'bad_credentials':
          console.error('GitHub rejected GITHUB_TOKEN. It may be wrong, expired or revoked.');
          return fail(502, 'upstream_error', UNAVAILABLE);
        case 'upstream':
          console.error(error);
          return fail(502, 'upstream_error', UNAVAILABLE);
      }
    }
  });
}

/**
 * The languages in ?lang=, without blanks or repeats: an empty list when it is missing, or null
 * when it names too many or one that is not a language name.
 */
function parseLanguages(value: string | undefined): string[] | null {
  if (value === undefined) {
    return [];
  }
  const names = [...new Set(value.split(',').map((name) => name.trim()))].filter(Boolean);
  if (names.length > TOP_LANGUAGE_COUNT || !names.every(isValidLanguage)) {
    return null;
  }
  return names;
}

/** The number in ?limit=, the default when it is missing, or null when it is not allowed. */
function parseLimit(value: string | undefined): number | null {
  if (value === undefined) {
    return DEFAULT_LIMIT;
  }
  if (!/^\d{1,2}$/.test(value)) {
    return null;
  }
  const limit = Number(value);
  return limit >= 1 && limit <= MAX_LIMIT ? limit : null;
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
