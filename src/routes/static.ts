import { Hono } from 'hono';
import { BADGE_ICONS } from '../render/icons.js';

/** Crawlers may read the pages, but have no reason to fetch the API or the card. */
export const ROBOTS_TXT = 'User-agent: *\nDisallow: /api/\n';

/** The site's icon: the card's star icon on a blue circle. */
export const FAVICON_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
  '<circle cx="16" cy="16" r="16" fill="#0969da"/>',
  `<g transform="translate(4 4) scale(1.5)" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${BADGE_ICONS.starstruck}</g>`,
  '</svg>',
].join('');

const DAY = 'public, max-age=86400';

/**
 * Small files browsers and crawlers ask for: /robots.txt, /favicon.svg, which the pages link to,
 * and /favicon.ico, which browsers request on their own. The .ico address answers with the same
 * SVG, which current browsers accept.
 */
export const staticFiles = new Hono()
  .get('/robots.txt', (c) => c.text(ROBOTS_TXT, 200, { 'Cache-Control': DAY }))
  .on('GET', ['/favicon.svg', '/favicon.ico'], (c) => {
    return c.body(FAVICON_SVG, 200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': DAY,
    });
  });
