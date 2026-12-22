import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FinderResult } from '../src/finder/find.js';
import type { RepositoryScore } from '../src/finder/score.js';
import { createGitHubClient } from '../src/github/client.js';
import type { LanguagesData } from '../src/github/queries.js';
import app from '../src/index.js';
import {
  describeScore,
  duration,
  finderPage,
  GRADE_LABELS,
  timeAgo,
} from '../src/render/pages/finder.js';
import { STYLES } from '../src/render/pages/layout.js';
import { issues } from '../src/routes/issues.js';
import { pages } from '../src/routes/pages.js';
import { contrast } from './helpers/contrast.js';
import { fakeFetch, jsonResponse } from './helpers/fetch.js';
import { finderFetch } from './helpers/finder.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

const search = loadFixture('issue-search');
const login = String((loadFixture('languages').body as { data: LanguagesData }).data.user?.login);
const recordedNow = Date.parse(`${search.recordedAt}T12:00:00Z`);
const recordedLanguages = Object.values(search.variables).map((query) => {
  return /language:"([^"]+)"/.exec(String(query))?.[1] ?? '';
});
const lang = recordedLanguages.join(',');

/** The pages and the API, sharing one fake GitHub that answers like the recorded responses. */
function siteWith(fetchFn: typeof fetch) {
  const client = createGitHubClient({ token: 'test-token', fetch: fetchFn });
  return new Hono()
    .route(
      '/',
      pages(
        () => client,
        () => recordedNow,
      ),
    )
    .route(
      '/',
      issues(
        () => client,
        () => recordedNow,
      ),
    );
}

const score = (changes: Partial<RepositoryScore> = {}): RepositoryScore => ({
  grade: 'good',
  sample: 11,
  replyRate: 1,
  medianReplyHours: 10,
  mergeRate: 0.64,
  ...changes,
});

const oneIssue: FinderResult = {
  user: 'octocat',
  languages: ['Go'],
  issues: [
    {
      repo: 'owner/name',
      number: 7,
      title: 'Fix <script>alert(1)</script> & more',
      url: 'https://github.com/owner/name/issues/7',
      labels: ['good first issue', '<b>'],
      updatedAt: new Date(recordedNow - 3 * 24 * 3600000).toISOString(),
      score: score(),
    },
  ],
  hidden: 0,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /u/:user', () => {
  it('lists the same issues as the API, from real recorded responses', async () => {
    const site = siteWith(finderFetch().fetch);

    const res = await site.request(`/u/${login}?lang=${lang}`);
    const api = (await (
      await site.request(`/api/issues?user=${login}&lang=${lang}&limit=30`)
    ).json()) as FinderResult;

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    const page = await res.text();
    expect(page).toContain(
      `<h1>Free issues for <a href="https://github.com/${login}">${login}</a></h1>`,
    );
    const links = [...page.matchAll(/<h2><a href="([^"]+)">/g)].map((match) => match[1]);
    expect(api.issues.length).toBeGreaterThan(0);
    expect(links).toEqual(api.issues.map(({ url }) => url));
    expect(page).toContain(`<strong>${GRADE_LABELS.good}</strong>`);
  });

  it('keeps a page for 1 hour on the CDN, like the API', async () => {
    const res = await siteWith(finderFetch().fetch).request(`/u/${login}?lang=${lang}`);

    expect(res.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(res.headers.get('vercel-cdn-cache-control')).toBe(
      'max-age=3600, stale-while-revalidate=10800',
    );
  });

  it('allows only its own stylesheet, by hash, and no scripts or frames', async () => {
    const res = await siteWith(finderFetch().fetch).request(`/u/${login}?lang=${lang}`);
    const page = await res.text();

    const styles = /<style>([\s\S]*?)<\/style>/.exec(page)?.[1] ?? '';
    const hash = createHash('sha256').update(styles).digest('base64');
    const policy = res.headers.get('content-security-policy') ?? '';
    expect(styles).toBe(STYLES);
    expect(policy).toContain(`style-src 'sha256-${hash}'`);
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('script-src');
    expect(page).not.toContain('<script');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  it('shows how many issues are hidden and links to them', () => {
    const result = { ...oneIssue, hidden: 2 };

    const page = String(
      finderPage(result, { user: 'octocat', lang: 'Go', all: false }, recordedNow),
    );

    expect(page).toContain('2 issues from repositories unlikely to merge outside pull requests');
    expect(page).toContain('href="/u/octocat?lang=Go&amp;all=true"');
  });

  it('keeps what was asked for in the form', () => {
    const page = String(
      finderPage(oneIssue, { user: 'octocat', lang: 'Go, "Rust"', all: true }, recordedNow),
    );

    expect(page).toContain('action="/u/octocat"');
    expect(page).toContain('value="Go, &quot;Rust&quot;"');
    expect(page).toMatch(/name="all"\s+value="true"\s+checked/);
    expect(page).toContain(
      'href="/api/issues?user=octocat&amp;lang=Go%2C+%22Rust%22&amp;all=true"',
    );
  });

  it('escapes what GitHub sends', () => {
    const page = String(
      finderPage(oneIssue, { user: 'octocat', lang: '', all: false }, recordedNow),
    );

    expect(page).toContain('Fix &lt;script&gt;alert(1)&lt;/script&gt; &amp; more');
    expect(page).toContain('<span class="label">&lt;b&gt;</span>');
    expect(page).not.toContain('<script>');
    expect(page).toContain('3 days ago');
  });

  it('says so when there are no languages or no issues', () => {
    const none = { ...oneIssue, languages: [], issues: [] };

    const page = String(finderPage(none, { user: 'octocat', lang: '', all: false }, recordedNow));

    expect(page).toContain('has no public repositories with code yet');
    expect(page).toContain('No free issues found right now.');
  });

  it.each([
    ['/u/bad_name', 400, 'is not a valid GitHub username.'],
    ['/u/octocat?lang=a,b,c,d', 400, 'Give up to 3 language names'],
    ['/u/octocat?all=yes', 400, 'all must be true or false.'],
  ])('answers %s with %i and a page that says why', async (path, status, message) => {
    const github = fakeFetch();
    const res = await siteWith(github.fetch).request(path);

    expect(res.status).toBe(status);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    expect(await res.text()).toContain(message);
    expect(github.calls).toHaveLength(0);
  });

  it('answers an unknown user with 404', async () => {
    const res = await siteWith(
      fakeFetch(fixtureResponse('badge-counts-unknown-user')).fetch,
    ).request('/u/no-such-user-here');

    expect(res.status).toBe(404);
    expect(await res.text()).toContain('No GitHub user is called no-such-user-here.');
  });

  it('answers a rate limit with 429 and Retry-After', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const limited = jsonResponse(
      { message: 'secondary rate limit' },
      { status: 403, headers: { 'retry-after': '60' } },
    );

    const res = await siteWith(fakeFetch(limited).fetch).request('/u/octocat');

    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(await res.text()).toContain('GitHub&#39;s rate limit was reached.');
  });

  it('answers 502 without a token, and logs it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const site = new Hono().route(
      '/',
      pages(() => null),
    );

    const res = await site.request('/u/octocat');

    expect(res.status).toBe(502);
    expect(await res.text()).toContain('GitHub could not be reached.');
    expect(error).toHaveBeenCalledOnce();
  });

  it('is served by the app', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await app.request('/u/bad_name');

    expect(res.status).toBe(400);
  });
});

describe('the words for a grade', () => {
  it('describes the numbers behind it', () => {
    expect(describeScore(score())).toBe(
      'replied to 100% of 11 recent outside pull requests, usually 10 hours to the first reply, merged 64% of those finished.',
    );
    expect(
      describeScore(score({ sample: 1, replyRate: 0, medianReplyHours: null, mergeRate: null })),
    ).toBe('replied to 0% of 1 recent outside pull request.');
    expect(describeScore(score({ sample: 0 }))).toBe(
      'no recent pull requests from people outside the project.',
    );
  });

  it.each([
    [0.4, 'under an hour'],
    [1, '1 hour'],
    [47.4, '47 hours'],
    [116, '5 days'],
  ])('writes %f hours as "%s"', (hours, words) => {
    expect(duration(hours)).toBe(words);
  });

  it.each([
    [0.5, 'less than an hour ago'],
    [1.5, '1 hour ago'],
    [23, '23 hours ago'],
    [30, 'yesterday'],
    [24 * 9, '9 days ago'],
  ])('writes %f hours ago as "%s"', (hours, words) => {
    expect(timeAgo(recordedNow - hours * 3600000, recordedNow)).toBe(words);
  });
});

describe('the page colors', () => {
  const themes = STYLES.split('@media (prefers-color-scheme: dark)');

  it.each([
    ['light', themes[0] ?? ''],
    ['dark', themes[1] ?? ''],
  ])('give text in the %s theme a contrast ratio of at least 4.5:1', (_, css) => {
    const color = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(css)?.[1] ?? '';
    for (const name of ['text', 'muted', 'link', 'good', 'slow', 'unlikely', 'unknown']) {
      expect(contrast(color(name), color('bg')), name).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color(name), color('surface')), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('give the button text a contrast ratio of at least 4.5:1', () => {
    expect(contrast('#ffffff', '#1f883d')).toBeGreaterThanOrEqual(4.5);
  });
});
