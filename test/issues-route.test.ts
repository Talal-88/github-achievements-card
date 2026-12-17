import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { freeIssues } from '../src/finder/filters.js';
import { toFoundIssue } from '../src/finder/search.js';
import { createGitHubClient } from '../src/github/client.js';
import type { IssueNode, IssueSearchData, LanguagesData } from '../src/github/queries.js';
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

/** What the recorded responses should give: the free issues, newest first. */
function expectedIssues(limit: number) {
  const found = [...(searchData.search0?.nodes ?? []), ...(searchData.search1?.nodes ?? [])];
  const unique = [...new Map((found as IssueNode[]).map((node) => [node.url, node])).values()];
  unique.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return freeIssues(unique, recordedNow).slice(0, limit).map(toFoundIssue);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/issues', () => {
  it('lists free issues from real recorded responses', async () => {
    const { app, github } = issuesApp(
      fixtureResponse('languages'),
      fixtureResponse('issue-search'),
    );

    const res = await app.request(`/api/issues?user=${login}&lang=${recordedLanguages.join(',')}`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    const body = (await res.json()) as { user: string; languages: string[]; issues: unknown[] };
    expect(body).toEqual({ user: login, languages: recordedLanguages, issues: expectedIssues(10) });
    expect(body.issues.length).toBeGreaterThan(0);
    expect(github.calls).toHaveLength(2);
    expect(github.calls[1]?.body).toMatchObject({ variables: search.variables });
  });

  it('searches the user’s top languages when no lang is given', async () => {
    const { app, github } = issuesApp(fixtureResponse('languages'), jsonResponse({ data: {} }));

    const res = await app.request(`/api/issues?user=${login}`);

    const body = (await res.json()) as { languages: string[] };
    expect(body.languages.length).toBeGreaterThan(0);
    expect(body.languages.length).toBeLessThanOrEqual(3);
    const variables = (github.calls[1]?.body as { variables: Record<string, string> }).variables;
    expect(Object.values(variables).map((query) => /language:"([^"]+)"/.exec(query)?.[1])).toEqual(
      body.languages,
    );
  });

  it('lists no issues, without searching, for a user with no languages', async () => {
    const data: LanguagesData = {
      user: { login: 'octocat', repositories: { nodes: [] } },
      rateLimit: null,
    };
    const { app, github } = issuesApp(jsonResponse({ data }));

    const res = await app.request('/api/issues?user=octocat');

    expect(await res.json()).toEqual({ user: 'octocat', languages: [], issues: [] });
    expect(github.calls).toHaveLength(1);
  });

  it('lists at most limit issues', async () => {
    const { app } = issuesApp(fixtureResponse('languages'), fixtureResponse('issue-search'));

    const res = await app.request(
      `/api/issues?user=${login}&lang=${recordedLanguages.join(',')}&limit=2`,
    );

    expect(((await res.json()) as { issues: unknown[] }).issues).toEqual(expectedIssues(2));
  });

  it('keeps a list for 1 hour on the CDN and not in browsers', async () => {
    const { app } = issuesApp(fixtureResponse('languages'), fixtureResponse('issue-search'));

    const res = await app.request(`/api/issues?user=${login}&lang=Go`);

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
