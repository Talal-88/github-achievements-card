import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBadgeCounts } from '../src/badges/compute.js';
import { createGitHubClient, type GitHubClient } from '../src/github/client.js';
import app from '../src/index.js';
import { ERROR_CACHE } from '../src/lib/cache.js';
import { cardData, renderCard, renderErrorCard } from '../src/render/card.js';
import { THEMES, type Theme } from '../src/render/themes.js';
import { card } from '../src/routes/card.js';
import { fakeFetch, jsonResponse, type FakeFetch } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';
import { assertWellFormedXml } from './helpers/xml.js';

const TOKEN = 'test-token-123';
const recordedLogin = String(loadFixture('badge-counts').variables.login);
const UNAVAILABLE = 'GitHub could not be reached. Please try again later.';

/** The card route, with a GitHub client whose fetch answers with the given responses. */
function cardApp(...responses: (Response | Error)[]): { app: Hono; github: FakeFetch } {
  const github = fakeFetch(...responses);
  const client = createGitHubClient({ token: TOKEN, fetch: github.fetch });
  return {
    app: new Hono().route(
      '/',
      card(() => client),
    ),
    github,
  };
}

/** The card the recorded response should give, made by the same code outside the route. */
async function recordedCard(theme: Theme): Promise<string> {
  const github = fakeFetch(fixtureResponse('badge-counts'));
  const client = createGitHubClient({ token: TOKEN, fetch: github.fetch });
  const counts = await fetchBadgeCounts(client, recordedLogin);
  return renderCard(cardData(counts), theme);
}

async function expectErrorCard(res: Response, message: string, theme: Theme = THEMES.light) {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
  expect(res.headers.get('cache-control')).toBe(ERROR_CACHE.browser);
  expect(res.headers.get('vercel-cdn-cache-control')).toBe(ERROR_CACHE.cdn);
  expect(await res.text()).toBe(renderErrorCard(message, theme));
}

/** Silences and records what the route logs. */
function captureLogs() {
  return {
    error: vi.spyOn(console, 'error').mockImplementation(() => undefined),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => undefined),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/card', () => {
  it('answers with the card made from a real recorded response', async () => {
    const { app, github } = cardApp(fixtureResponse('badge-counts'));

    const res = await app.request(`/api/card?user=${recordedLogin}`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
    const svg = await res.text();
    expect(svg).toBe(await recordedCard(THEMES.light));
    expect(svg).toContain(`GitHub achievement progress for ${recordedLogin}`);
    expect(() => assertWellFormedXml(svg)).not.toThrow();
    expect(github.calls).toHaveLength(1);
  });

  it('leaves out the badges named in hide, case and repeats ignored', async () => {
    const { app } = cardApp(fixtureResponse('badge-counts'));
    const github = fakeFetch(fixtureResponse('badge-counts'));
    const counts = await fetchBadgeCounts(
      createGitHubClient({ token: TOKEN, fetch: github.fetch }),
      recordedLogin,
    );

    const res = await app.request(
      `/api/card?user=${recordedLogin}&hide=QuickDraw,%20yolo,,yolo,starstruck`,
    );

    const svg = await res.text();
    expect(svg).toBe(renderCard(cardData(counts, ['quickdraw', 'yolo', 'starstruck'])));
    expect(svg).not.toContain('Quickdraw');
    expect(svg).not.toContain('YOLO');
    expect(svg).not.toContain('Starstruck');
    expect(svg).toContain('Public Sponsor');
    expect(svg).toContain('Pull Shark');
  });

  it('draws the dark card for theme=dark', async () => {
    const { app } = cardApp(fixtureResponse('badge-counts'));

    const res = await app.request(`/api/card?user=${recordedLogin}&theme=dark`);

    expect(await res.text()).toBe(await recordedCard(THEMES.dark));
  });

  it('keeps a card for 6 hours on the CDN and 1 hour in browsers', async () => {
    const { app } = cardApp(fixtureResponse('badge-counts'));

    const res = await app.request(`/api/card?user=${recordedLogin}`);

    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(res.headers.get('vercel-cdn-cache-control')).toBe(
      'max-age=21600, stale-while-revalidate=86400',
    );
  });

  it('keeps an error card for 5 minutes on the CDN and not at all in browsers', () => {
    expect(ERROR_CACHE).toEqual({
      browser: 'public, max-age=0, must-revalidate',
      cdn: 'max-age=300',
    });
  });

  it('stops the SVG from running scripts or being read as another type', async () => {
    const { app } = cardApp();

    const res = await app.request('/api/card?user=bad!');

    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'",
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it.each([
    ['', 'Add ?user= and a GitHub username to the address.'],
    ['?user=', 'Add ?user= and a GitHub username to the address.'],
    ['?user=bad%20name', '"bad name" is not a valid GitHub username.'],
    [`?user=${'a'.repeat(40)}`, `"${'a'.repeat(19)}…" is not a valid GitHub username.`],
    ['?user=%3Cscript%3E', '"<script>" is not a valid GitHub username.'],
    ['?user=octocat&theme=blue', 'The theme must be light or dark.'],
  ])('answers "%s" with an error card and no GitHub call', async (query, message) => {
    const { app, github } = cardApp();

    const res = await app.request(`/api/card${query}`);

    await expectErrorCard(res, message);
    expect(github.calls).toHaveLength(0);
  });

  it.each([
    ['hide=quickdraw,stars', '"stars" is not a badge the card can hide.'],
    [
      'hide=pull-shark,starstruck,galaxy-brain,pair-extraordinaire,quickdraw,yolo,public-sponsor',
      'hide leaves no badges to show.',
    ],
  ])('answers %s with an error card, without asking GitHub', async (query, message) => {
    const { app, github } = cardApp();

    await expectErrorCard(await app.request(`/api/card?user=octocat&${query}`), message);
    expect(github.calls).toHaveLength(0);
  });

  it('never puts the raw input into the SVG', async () => {
    const { app } = cardApp();

    const svg = await (await app.request('/api/card?user=%3Cscript%3E')).text();

    expect(svg).not.toContain('<script>');
    expect(() => assertWellFormedXml(svg)).not.toThrow();
  });

  it('draws error cards in the theme that was asked for', async () => {
    const { app } = cardApp();

    const res = await app.request('/api/card?user=bad!&theme=dark');

    await expectErrorCard(res, '"bad!" is not a valid GitHub username.', THEMES.dark);
  });

  it('says so when the user does not exist, from a real recorded response', async () => {
    const { app } = cardApp(fixtureResponse('badge-counts-unknown-user'));

    const res = await app.request('/api/card?user=no-such-user-for-fixtures');

    await expectErrorCard(res, 'No GitHub user is called no-such-user-for-fixtures.');
  });

  it('says so when the rate limit is used up, and logs a warning', async () => {
    const logs = captureLogs();
    const { app } = cardApp(
      jsonResponse(
        { message: 'Too many requests' },
        { status: 429, headers: { 'retry-after': '30' } },
      ),
    );

    const res = await app.request('/api/card?user=octocat');

    await expectErrorCard(res, "GitHub's rate limit was reached. Please try again later.");
    expect(logs.warn).toHaveBeenCalledOnce();
  });

  it('logs a GitHub failure and asks to try again later', async () => {
    const logs = captureLogs();
    const { app } = cardApp(jsonResponse({ message: 'Bad gateway' }, { status: 502 }));

    const res = await app.request('/api/card?user=octocat');

    await expectErrorCard(res, UNAVAILABLE);
    expect(logs.error).toHaveBeenCalledOnce();
  });

  it('logs a rejected token without the token itself', async () => {
    const logs = captureLogs();
    const { app } = cardApp(jsonResponse({ message: 'Bad credentials' }, { status: 401 }));

    const res = await app.request('/api/card?user=octocat');

    await expectErrorCard(res, UNAVAILABLE);
    expect(logs.error).toHaveBeenCalledWith(
      'GitHub rejected GITHUB_TOKEN. It may be wrong, expired or revoked.',
    );
    expect(JSON.stringify(logs.error.mock.calls)).not.toContain(TOKEN);
  });

  it('logs a missing token and asks to try again later', async () => {
    const logs = captureLogs();
    const noToken = new Hono().route(
      '/',
      card(() => null),
    );

    const res = await noToken.request('/api/card?user=octocat');

    await expectErrorCard(res, UNAVAILABLE);
    expect(logs.error).toHaveBeenCalledWith(
      'GITHUB_TOKEN is not set, so the card cannot reach GitHub.',
    );
  });

  it('answers an unexpected error with an error card and logs it', async () => {
    const logs = captureLogs();
    const broken = new Hono().route(
      '/',
      card((): GitHubClient => {
        throw new Error('something broke');
      }),
    );

    const res = await broken.request('/api/card?user=octocat');

    await expectErrorCard(res, UNAVAILABLE);
    expect(logs.error).toHaveBeenCalledOnce();
  });

  it('is served by the app', async () => {
    const res = await app.request('/api/card');

    await expectErrorCard(res, 'Add ?user= and a GitHub username to the address.');
  });
});
