import { describe, expect, it } from 'vitest';
import app from '../src/index.js';
import { FAVICON_SVG, ROBOTS_TXT } from '../src/routes/static.js';
import { assertWellFormedXml } from './helpers/xml.js';

describe('static files', () => {
  it('serves robots.txt that keeps crawlers out of the API', async () => {
    const res = await app.request('/robots.txt');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/plain/);
    expect(await res.text()).toBe(ROBOTS_TXT);
    expect(ROBOTS_TXT).toContain('Disallow: /api/');
  });

  it.each(['/favicon.svg', '/favicon.ico'])('serves the icon at %s', async (path) => {
    const res = await app.request(path);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(await res.text()).toBe(FAVICON_SVG);
  });

  it('draws a well-formed icon', () => {
    expect(() => assertWellFormedXml(FAVICON_SVG)).not.toThrow();
  });

  it('is linked from every page', async () => {
    const page = await (await app.request('/')).text();

    expect(page).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
  });
});
