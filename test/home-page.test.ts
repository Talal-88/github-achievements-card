import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import app from '../src/index.js';
import { PAGE_CACHE } from '../src/lib/cache.js';
import { snippet } from '../src/render/pages/home.js';
import { pages } from '../src/routes/pages.js';
import { fakeFetch } from './helpers/fetch.js';

function site() {
  const github = fakeFetch();
  return {
    site: new Hono().route(
      '/',
      pages(() => null),
    ),
    github,
  };
}

describe('GET /', () => {
  it('asks for a username, without a card yet', async () => {
    const res = await site().site.request('/');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    const page = await res.text();
    expect(page).toContain('<h1>See how close you are to your next GitHub achievement</h1>');
    expect(page).toMatch(/<input\s+type="text"\s+name="user"\s+value=""/);
    expect(page).not.toContain('Your card');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  it('shows the card in both themes and a snippet for the README', async () => {
    const res = await site().site.request('/?user=octocat&hide=yolo&hide=quickdraw,bogus,yolo');

    const page = await res.text();
    expect(page).toContain(
      'srcset="/api/card?user=octocat&amp;theme=dark&amp;hide=yolo,quickdraw"',
    );
    expect(page).toContain('src="/api/card?user=octocat&amp;hide=yolo,quickdraw"');
    expect(page).toContain('alt="GitHub achievement progress for octocat"');
    expect(page).toContain('href="/u/octocat"');
    expect(page).toMatch(/value="yolo"\s+checked/);
    expect(page).toMatch(/value="quickdraw"\s+checked/);
    expect(page).not.toMatch(/value="starstruck"\s+checked/);
    expect(page).toContain('&lt;a href=&quot;http://localhost/u/octocat&quot;&gt;');
  });

  it('keeps the page for an hour in browsers and a day on the CDN', async () => {
    const res = await site().site.request('/?user=octocat');

    expect(res.headers.get('cache-control')).toBe(PAGE_CACHE.browser);
    expect(res.headers.get('vercel-cdn-cache-control')).toBe(PAGE_CACHE.cdn);
  });

  it('says so for a username GitHub would not allow, and shows no card', async () => {
    const res = await site().site.request('/?user=%3Cbad%20name%3E');

    expect(res.status).toBe(400);
    const page = await res.text();
    expect(page).toContain(
      'role="alert">&quot;&lt;bad name&gt;&quot; is not a valid GitHub username.',
    );
    expect(page).toContain('aria-invalid="true"');
    expect(page).not.toContain('Your card');
  });

  it('never asks GitHub for anything', async () => {
    const { site: route, github } = site();

    await route.request('/?user=octocat');

    expect(github.calls).toHaveLength(0);
  });

  it('is served by the app', async () => {
    expect((await app.request('/')).status).toBe(200);
  });
});

describe('snippet', () => {
  it('links the card to the finder page, with the dark card for dark themes', () => {
    expect(snippet({ user: 'octocat', hide: ['yolo'] }, 'https://example.vercel.app')).toBe(
      [
        '<a href="https://example.vercel.app/u/octocat">',
        '  <picture>',
        '    <source media="(prefers-color-scheme: dark)" srcset="https://example.vercel.app/api/card?user=octocat&theme=dark&hide=yolo">',
        '    <img alt="GitHub achievement progress for octocat" src="https://example.vercel.app/api/card?user=octocat&hide=yolo">',
        '  </picture>',
        '</a>',
      ].join('\n'),
    );
  });
});
