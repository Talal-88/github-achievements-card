import { Hono, type Context } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { createFinderCaches, type FinderCaches } from '../finder/find.js';
import { MAX_LIMIT, parseFinderRequest, runFinder } from '../finder/request.js';
import type { GitHubClient } from '../github/client.js';
import { ERROR_CACHE, ISSUES_CACHE, PAGE_CACHE, type CachePolicy } from '../lib/cache.js';
import { isValidLogin } from '../lib/validate.js';
import { isBadgeId } from '../badges/rules.js';
import { finderErrorPage, finderPage, type FinderQuery } from '../render/pages/finder.js';
import { homePage } from '../render/pages/home.js';
import type { Html } from '../render/pages/html.js';
import { STYLES_HASH } from '../render/pages/layout.js';

/**
 * Security headers for the pages. They run no scripts, load styles only from the one inline
 * stylesheet, images only from this site, and cannot be put in a frame.
 */
export const pageHeaders = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    styleSrc: [STYLES_HASH],
    imgSrc: ["'self'"],
    formAction: ["'self'"],
    baseUri: ["'none'"],
    frameAncestors: ["'none'"],
  },
  referrerPolicy: 'strict-origin-when-cross-origin',
  crossOriginEmbedderPolicy: false,
});

/**
 * The pages. GET /?user=&hide= is the start page, with the card and a snippet for a profile
 * README. GET /u/<login>?lang=&all= lists the free issues for a user, like /api/issues but as
 * HTML, with up to 30 issues.
 *
 * `github`, `now` and `caches` are as for the issues route. The routes share one `caches` in the
 * app, so the page and the API use the same grades.
 */
export function pages(
  github: () => GitHubClient | null,
  now: () => number = () => Date.now(),
  caches: FinderCaches = createFinderCaches(),
): Hono {
  return new Hono()
    .use('/', pageHeaders)
    .use('/u/*', pageHeaders)
    .get('/', (c) => {
      const user = (c.req.query('user') ?? '').trim();
      const hide = (c.req.queries('hide') ?? [])
        .flatMap((value) => value.split(','))
        .filter(isBadgeId);
      const error =
        user === '' || isValidLogin(user) ? undefined : `"${user}" is not a valid GitHub username.`;
      const body = homePage(
        { user, hide: [...new Set(hide)], ...(error ? { error } : {}) },
        origin(c),
      );
      return page(c, body, error ? 400 : 200, PAGE_CACHE);
    })
    .get('/u/:user', async (c) => {
      const user = c.req.param('user');
      const query: FinderQuery = {
        user,
        lang: c.req.query('lang') ?? '',
        all: c.req.query('all') === 'true',
      };
      const request = parseFinderRequest(user, (name) => c.req.query(name), MAX_LIMIT);
      if (!request.ok) {
        return page(
          c,
          finderErrorPage(request.failure, query),
          request.failure.status,
          ERROR_CACHE,
        );
      }
      const time = now();
      const outcome = await runFinder(github, request.value, time, caches);
      if (!outcome.ok) {
        const { failure } = outcome;
        const retry: Record<string, string> = {};
        if (failure.retryAfterSeconds !== undefined) {
          retry['Retry-After'] = String(failure.retryAfterSeconds);
        }
        return page(c, finderErrorPage(failure, query), failure.status, ERROR_CACHE, retry);
      }
      return page(c, finderPage(outcome.value, query, time), 200, ISSUES_CACHE);
    });
}

function page(
  c: Context,
  body: Html,
  status: 200 | 400 | 404 | 429 | 502,
  cache: CachePolicy,
  headers: Record<string, string> = {},
): Response | Promise<Response> {
  return c.html(body, status, {
    'Cache-Control': cache.browser,
    'Vercel-CDN-Cache-Control': cache.cdn,
    ...headers,
  });
}

/**
 * Where the app runs, for links that leave the site. Vercel and the dev server give the request's
 * own host, so a self-hosted copy links to itself.
 */
function origin(c: Context): string {
  return new URL(c.req.url).origin;
}
