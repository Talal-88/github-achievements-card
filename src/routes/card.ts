import { Hono, type Context } from 'hono';
import { badgeProgress, fetchBadgeCounts } from '../badges/compute.js';
import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import { CARD_CACHE, ERROR_CACHE, type CachePolicy } from '../lib/cache.js';
import { isValidLogin } from '../lib/validate.js';
import { renderCard, renderErrorCard } from '../render/card.js';
import { isThemeName, THEMES } from '../render/themes.js';
import { truncate } from '../render/xml.js';

/** What the error card says when the server cannot get the counts. The real reason is logged. */
const UNAVAILABLE = 'GitHub could not be reached. Please try again later.';
const RATE_LIMITED = "GitHub's rate limit was reached. Please try again later.";

/**
 * GET /api/card?user=<login>&theme=light|dark answers with the card as an SVG image.
 *
 * Every answer is an image with status 200. When the card cannot show progress, it is an error
 * card that says why, so a README never shows a broken image. Error cards are kept for a short
 * time only. Vercel's CDN would not cache a 400, 429 or 5xx status at all, so with those statuses
 * every view of a failing card would reach GitHub again.
 *
 * `github` returns the client to use, or null when the server has no token.
 */
export function card(github: () => GitHubClient | null): Hono {
  return new Hono().get('/api/card', async (c) => {
    const themeName = c.req.query('theme') ?? 'light';
    if (!isThemeName(themeName)) {
      return image(c, renderErrorCard('The theme must be light or dark.'), ERROR_CACHE);
    }
    const theme = THEMES[themeName];
    const fail = (message: string): Response => {
      return image(c, renderErrorCard(message, theme), ERROR_CACHE);
    };

    const user = c.req.query('user') ?? '';
    if (user === '') {
      return fail('Add ?user= and a GitHub username to the address.');
    }
    if (!isValidLogin(user)) {
      return fail(`"${truncate(user, 20)}" is not a valid GitHub username.`);
    }
    try {
      const client = github();
      if (client === null) {
        console.error('GITHUB_TOKEN is not set, so the card cannot reach GitHub.');
        return fail(UNAVAILABLE);
      }
      const counts = await fetchBadgeCounts(client, user);
      const svg = renderCard({ login: counts.login, badges: badgeProgress(counts) }, theme);
      return image(c, svg, CARD_CACHE);
    } catch (error) {
      return fail(messageFor(error, user));
    }
  });
}

/** What the error card says about a failure. Failures that need the owner's attention are logged. */
function messageFor(error: unknown, user: string): string {
  if (!(error instanceof GitHubError)) {
    console.error(error);
    return UNAVAILABLE;
  }
  switch (error.kind) {
    case 'not_found':
      return `No GitHub user is called ${user}.`;
    case 'rate_limited':
      console.warn(`GitHub rate limit: ${error.message}`);
      return RATE_LIMITED;
    case 'bad_credentials':
      console.error('GitHub rejected GITHUB_TOKEN. It may be wrong, expired or revoked.');
      return UNAVAILABLE;
    case 'upstream':
      console.error(error);
      return UNAVAILABLE;
  }
}

/**
 * Sends an SVG with its cache headers. The Content-Security-Policy stops the SVG from running
 * scripts or loading anything if someone opens it directly, and nosniff keeps browsers from
 * reading it as another type.
 */
function image(c: Context, svg: string, cache: CachePolicy): Response {
  return c.body(svg, 200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': cache.browser,
    'Vercel-CDN-Cache-Control': cache.cdn,
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'X-Content-Type-Options': 'nosniff',
  });
}
