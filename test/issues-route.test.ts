import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { freeIssues } from '../src/finder/filters.js';
import { MAX_SCORED_REPOSITORIES } from '../src/finder/find.js';
import type { Grade, RepositoryScore } from '../src/finder/score.js';
import { toFoundIssue, type FoundIssue } from '../src/finder/search.js';
import { createGitHubClient } from '../src/github/client.js';
import type {
  IssueNode,
  IssueSearchData,
  LanguagesData,
  PullRequestNode,
} from '../src/github/queries.js';
import app from '../src/index.js';
import { issues } from '../src/routes/issues.js';
import { fakeFetch, jsonResponse, type FakeFetch } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

const search = loadFixture('issue-search');
const searchData = (search.body as { data: IssueSearchData }).data;
const languagesData = (loadFixture('languages').body as { data: LanguagesData }).data;
const login = String(languagesData.user?.login);
/** Noon on the day the search was recorded, so the time limits apply as they did then. */
const recordedNow = Date.parse(`${search.recordedAt}T12:00:00Z`);
/** The languages the recorded search used, in the order of its variables. */
const recordedLanguages = Object.values(search.variables).map((query) => {
  return /language:"([^"]+)"/.exec(String(query))?.[1] ?? '';
});

/** The route, with a GitHub client whose fetch answers with the given responses. */
function issuesApp(...responses: (Response | Error)[]): { app: Hono; github: FakeFetch } {
  const github = fakeFetch(...responses);
  const client = createGitHubClient({ token: 'test-token', fetch: github.fetch });
  return {
    app: new Hono().route(
      '/',
      issues(
        () => client,
        () => recordedNow,
      ),
    ),
    github,
  };
}

/** The free issues in the recorded search, newest first. */
function recordedFreeIssues(): IssueNode[] {
  const found = [...(searchData.search0?.nodes ?? []), ...(searchData.search1?.nodes ?? [])];
  const unique = [...new Map((found as IssueNode[]).map((node) => [node.url, node])).values()];
  unique.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return freeIssues(unique, recordedNow);
}

/** The first repositories of the recorded free issues, which the finder grades. */
const gradedRepositories = [
  ...new Set(recordedFreeIssues().map(({ repository }) => repository.nameWithOwner)),
].slice(0, MAX_SCORED_REPOSITORIES);

/** Five outside pull requests that give a repository this grade. */
function sampleFor(grade: Grade): Partial<PullRequestNode>[] {
  const opened = Date.parse('2026-11-01T00:00:00Z');
  const pullRequest = (replyHours: number | null, merged: boolean): PullRequestNode => ({
    authorAssociation: 'NONE',
    author: { __typename: 'User' },
    createdAt: new Date(opened).toISOString(),
    state: merged ? 'MERGED' : 'CLOSED',
    mergedAt:
      merged && replyHours !== null ? new Date(opened + replyHours * 3600000).toISOString() : null,
    comments: { nodes: [] },
    reviews: { nodes: [] },
  });
  const five = (replyHours: number | null, merged: boolean) =>
    Array.from({ length: 5 }, () => pullRequest(replyHours, merged));
  switch (grade) {
    case 'good':
      return five(1, true);
    case 'slow':
      return five(100, true);
    case 'unlikely':
      return five(null, false);
    case 'unknown':
      return [];
  }
}

/**
 * The route with a fake GitHub that answers each query the finder sends: the recorded languages
 * and search, and made-up pull requests that give each repository the grade asked for, `good`
 * when none is.
 */
function finderApp(grades: Record<string, Grade> = {}) {
  const queries: { name: string; variables: Record<string, string> }[] = [];
  const fetchFn: typeof fetch = (_, init) => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    const { query, variables } = JSON.parse(body) as {
      query: string;
      variables: Record<string, string>;
    };
    const name = /query (\w+)/.exec(query)?.[1] ?? '';
    queries.push({ name, variables });
    if (name === 'Languages') {
      return Promise.resolve(fixtureResponse('languages'));
    }
    if (name === 'IssueSearch') {
      return Promise.resolve(fixtureResponse('issue-search'));
    }
    const data = Object.fromEntries(
      Object.entries(variables).map(([key, value]) => {
        const repository = /^repo:(\S+)/.exec(value)?.[1] ?? '';
        return [key, { nodes: sampleFor(grades[repository] ?? 'good') }];
      }),
    );
    return Promise.resolve(jsonResponse({ data: { ...data, rateLimit: { cost: 1 } } }));
  };
  const client = createGitHubClient({ token: 'test-token', fetch: fetchFn });
  const route = new Hono().route(
    '/',
    issues(
      () => client,
      () => clock,
    ),
  );
  return { app: route, queries };
}

const recordedQuery = `user=${login}&lang=${recordedLanguages.join(',')}`;

interface Answer {
  user: string;
  languages: string[];
  issues: (FoundIssue & { score: RepositoryScore })[];
  hidden: number;
}

/** The time finderApp's route sees. Tests that move it are reset after each test. */
let clock = recordedNow;

afterEach(() => {
  vi.restoreAllMocks();
  clock = recordedNow;
});

describe('GET /api/issues', () => {
  it('lists free issues from real recorded responses, with their grades', async () => {
    const { app, queries } = finderApp();

    const res = await app.request(`/api/issues?${recordedQuery}`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    const body = (await res.json()) as Answer;
    const expected = recordedFreeIssues()
      .filter(({ repository }) => gradedRepositories.includes(repository.nameWithOwner))
      .slice(0, 10)
      .map(toFoundIssue);
    expect(body).toMatchObject({ user: login, languages: recordedLanguages, hidden: 0 });
    const withoutScores = body.issues.map(({ repo, number, title, url, labels, updatedAt }) => {
      return { repo, number, title, url, labels, updatedAt };
    });
    expect(withoutScores).toEqual(expected);
    expect(body.issues.every(({ score }) => score.grade === 'good')).toBe(true);
    expect(body.issues[0]?.score).toEqual({
      grade: 'good',
      sample: 5,
      replyRate: 1,
      medianReplyHours: 1,
      mergeRate: 1,
    });
    expect(queries.map(({ name }) => name)).toEqual(['Languages', 'IssueSearch', 'Score', 'Score']);
    expect(queries[1]?.variables).toEqual(search.variables);
    const scored = queries.slice(2).flatMap(({ variables }) => Object.values(variables));
    expect(scored.map((query) => /^repo:(\S+)/.exec(query)?.[1])).toEqual(gradedRepositories);
  });

  it('lists the best graded repositories first, and hides the unlikely ones', async () => {
    const [first = '', second = '', third = ''] = gradedRepositories;
    const grades: Record<string, Grade> = {
      [first]: 'unlikely',
      [second]: 'unknown',
      [third]: 'slow',
    };
    const { app } = finderApp(grades);

    const body = (await (
      await app.request(`/api/issues?${recordedQuery}&limit=30`)
    ).json()) as Answer;
    const all = (await (
      await finderApp(grades).app.request(`/api/issues?${recordedQuery}&limit=30&all=true`)
    ).json()) as Answer;

    const order = ['good', 'slow', 'unknown', 'unlikely'];
    const ranks = all.issues.map(({ score }) => order.indexOf(score.grade));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    const unlikely = all.issues.filter(({ repo }) => repo === first);
    expect(unlikely.length).toBeGreaterThan(0);
    expect(all.issues.slice(-unlikely.length)).toEqual(unlikely);
    expect(all.hidden).toBe(0);
    expect(body.hidden).toBe(unlikely.length);
    expect(body.issues).toEqual(all.issues.slice(0, all.issues.length - unlikely.length));
  });

  it('keeps grades for a day and languages for 6 hours between requests', async () => {
    const { app, queries } = finderApp();
    const at = (hours: number) => {
      clock = recordedNow + hours * 60 * 60 * 1000;
    };

    at(0);
    await app.request(`/api/issues?${recordedQuery}`);
    at(5);
    await app.request(`/api/issues?${recordedQuery}&limit=3`);
    at(23);
    await app.request(
      `/api/issues?user=${login.toUpperCase()}&lang=${recordedLanguages.join(',')}`,
    );
    at(24);
    await app.request(`/api/issues?${recordedQuery}`);

    expect(queries.map(({ name }) => name)).toEqual([
      'Languages',
      'IssueSearch',
      'Score',
      'Score',
      'IssueSearch',
      'Languages',
      'IssueSearch',
      'IssueSearch',
      'Score',
      'Score',
    ]);
  });

  it('searches the user’s top languages when no lang is given', async () => {
    const { app, queries } = finderApp();

    const body = (await (await app.request(`/api/issues?user=${login}`)).json()) as Answer;

    expect(body.languages.length).toBeGreaterThan(0);
    expect(body.languages.length).toBeLessThanOrEqual(3);
    const variables = Object.values(queries[1]?.variables ?? {});
    expect(variables.map((query) => /language:"([^"]+)"/.exec(query)?.[1])).toEqual(body.languages);
  });

  it('lists no issues, without searching, for a user with no languages', async () => {
    const data: LanguagesData = {
      user: { login: 'octocat', repositories: { nodes: [] } },
      rateLimit: null,
    };
    const { app, github } = issuesApp(jsonResponse({ data }));

    const res = await app.request('/api/issues?user=octocat');

    expect(await res.json()).toEqual({ user: 'octocat', languages: [], issues: [], hidden: 0 });
    expect(github.calls).toHaveLength(1);
  });

  it('lists at most limit issues', async () => {
    const { app } = finderApp();

    const body = (await (
      await app.request(`/api/issues?${recordedQuery}&limit=2`)
    ).json()) as Answer;
    const more = (await (
      await finderApp().app.request(`/api/issues?${recordedQuery}`)
    ).json()) as Answer;

    expect(body.issues).toEqual(more.issues.slice(0, 2));
  });

  it('keeps a list for 1 hour on the CDN and not in browsers', async () => {
    const { app } = finderApp();

    const res = await app.request(`/api/issues?${recordedQuery}`);

    expect(res.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(res.headers.get('vercel-cdn-cache-control')).toBe(
      'max-age=3600, stale-while-revalidate=10800',
    );
  });

  it.each([
    ['', 'invalid_username'],
    ['?user=bad%20name', 'invalid_username'],
    ['?user=octocat&lang=Go%22', 'invalid_language'],
    ['?user=octocat&lang=Go,Rust,C,Zig', 'invalid_language'],
    ['?user=octocat&lang=Go%20language:Rust', 'invalid_language'],
    ['?user=octocat&limit=0', 'invalid_limit'],
    ['?user=octocat&limit=31', 'invalid_limit'],
    ['?user=octocat&limit=ten', 'invalid_limit'],
    ['?user=octocat&limit=-1', 'invalid_limit'],
    ['?user=octocat&all=yes', 'invalid_all'],
  ])('answers "%s" with 400 %s and no GitHub call', async (query, code) => {
    const { app, github } = issuesApp();

    const res = await app.request(`/api/issues${query}`);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code } });
    expect(github.calls).toHaveLength(0);
  });

  it('accepts languages with spaces and signs, and drops blanks and repeats', async () => {
    const { app, github } = issuesApp(fixtureResponse('languages'), jsonResponse({ data: {} }));

    const res = await app.request(
      `/api/issues?user=${login}&lang=C%2B%2B,%20Jupyter%20Notebook,,C%2B%2B`,
    );

    expect(((await res.json()) as { languages: string[] }).languages).toEqual([
      'C++',
      'Jupyter Notebook',
    ]);
    expect(github.calls).toHaveLength(2);
  });

  it('answers an unknown user with 404 user_not_found', async () => {
    const { app } = issuesApp(jsonResponse({ data: { user: null, rateLimit: null } }));

    const res = await app.request('/api/issues?user=octocat');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'user_not_found', message: 'No GitHub user is called octocat.' },
    });
  });

  it('answers a rate limit with 429 and when to try again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { app } = issuesApp(
      jsonResponse(
        { message: 'secondary rate limit' },
        { status: 429, headers: { 'retry-after': '30' } },
      ),
    );

    const res = await app.request('/api/issues?user=octocat');

    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
    expect(await res.json()).toMatchObject({ error: { code: 'rate_limited' } });
  });

  it.each([
    ['a rejected token', jsonResponse({}, { status: 401 })],
    ['a GitHub failure', jsonResponse({}, { status: 502 })],
    ['a network error', new Error('socket hang up')],
  ])('answers %s with 502 upstream_error and logs it', async (_, response) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { app } = issuesApp(response);

    const res = await app.request('/api/issues?user=octocat');

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: {
        code: 'upstream_error',
        message: 'GitHub could not be reached. Please try again later.',
      },
    });
    expect(error).toHaveBeenCalled();
  });

  it('answers 502 when the server has no token', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const route = new Hono().route(
      '/',
      issues(() => null),
    );

    const res = await route.request('/api/issues?user=octocat');

    expect(res.status).toBe(502);
    expect(error).toHaveBeenCalledWith(
      'GITHUB_TOKEN is not set, so the finder cannot reach GitHub.',
    );
  });

  it('is served by the app', async () => {
    const res = await app.request('/api/issues');

    expect(res.status).toBe(400);
  });
});
