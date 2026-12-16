import { describe, expect, it } from 'vitest';
import {
  clientFromEnv,
  createGitHubClient,
  GITHUB_GRAPHQL_URL,
  type GitHubClient,
} from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import { VERSION } from '../src/version.js';
import { fakeFetch, jsonResponse } from './helpers/fetch.js';

const TOKEN = 'test-token-123';
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
/** GitHub sends the reset time in seconds. This one is ten minutes after NOW. */
const RESET = NOW / 1000 + 600;
const QUERY = '{ viewer { login } }';

function rateLimitHeaders(remaining: number): Record<string, string> {
  return {
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': String(remaining),
    'x-ratelimit-used': String(5000 - remaining),
    'x-ratelimit-reset': String(RESET),
    'x-ratelimit-resource': 'graphql',
  };
}

function clientWith(fetchFn: typeof fetch): GitHubClient {
  return createGitHubClient({ token: TOKEN, fetch: fetchFn, now: () => NOW });
}

/** Waits for a query that should fail and returns its GitHubError. */
async function failure(promise: Promise<unknown>): Promise<GitHubError> {
  const error = await promise.then(
    () => {
      throw new Error('Expected the query to fail, but it succeeded.');
    },
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(GitHubError);
  return error as GitHubError;
}

describe('createGitHubClient', () => {
  it('needs a token', () => {
    expect(() => createGitHubClient({ token: '' })).toThrow('GITHUB_TOKEN');
  });

  it('posts the query with the token, a user agent and a timeout, and returns the data', async () => {
    const github = fakeFetch(jsonResponse({ data: { viewer: { login: 'octocat' } } }));
    const document = 'query ($n: Int) { viewer { login } }';

    const data = await clientWith(github.fetch).query(document, { n: 1 });

    expect(data).toEqual({ viewer: { login: 'octocat' } });
    expect(github.calls).toHaveLength(1);
    const call = github.calls[0]!;
    expect(call.url).toBe(GITHUB_GRAPHQL_URL);
    expect(call.method).toBe('POST');
    expect(call.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(call.headers.get('user-agent')).toBe(`github-achievements-card/${VERSION}`);
    expect(call.body).toEqual({ query: document, variables: { n: 1 } });
    expect(call.signal).toBeInstanceOf(AbortSignal);
  });

  it('remembers the rate limit from the response headers', async () => {
    const github = fakeFetch(jsonResponse({ data: {} }, { headers: rateLimitHeaders(4321) }));
    const client = clientWith(github.fetch);
    expect(client.rateLimit()).toBeNull();

    await client.query(QUERY);

    expect(client.rateLimit()).toEqual({
      limit: 5000,
      remaining: 4321,
      used: 679,
      resetAt: RESET * 1000,
    });
  });

  it('stops before the reserve and starts again after the reset', async () => {
    let now = NOW;
    const github = fakeFetch(
      jsonResponse({ data: {} }, { headers: rateLimitHeaders(499) }),
      jsonResponse({ data: {} }, { headers: rateLimitHeaders(5000) }),
    );
    const client = createGitHubClient({ token: TOKEN, fetch: github.fetch, now: () => now });
    await client.query(QUERY);

    const error = await failure(client.query(QUERY));
    expect(error.kind).toBe('rate_limited');
    expect(error.retryAfterSeconds).toBe(600);
    expect(github.calls).toHaveLength(1);

    now = RESET * 1000;
    await client.query(QUERY);
    expect(github.calls).toHaveLength(2);
  });

  it('waits as long as GitHub asked before calling it again', async () => {
    let now = NOW;
    const github = fakeFetch(
      jsonResponse(
        { message: 'Too many requests' },
        { status: 429, headers: { 'retry-after': '30' } },
      ),
      jsonResponse({ data: {} }),
    );
    const client = createGitHubClient({ token: TOKEN, fetch: github.fetch, now: () => now });
    expect((await failure(client.query(QUERY))).retryAfterSeconds).toBe(30);

    now = NOW + 29_000;
    const error = await failure(client.query(QUERY));
    expect(error.kind).toBe('rate_limited');
    expect(error.retryAfterSeconds).toBe(1);
    expect(github.calls).toHaveLength(1);

    now = NOW + 30_000;
    await client.query(QUERY);
    expect(github.calls).toHaveLength(2);
  });

  it('reports a rejected token without repeating it or keeping the anonymous limit', async () => {
    const github = fakeFetch(
      jsonResponse(
        { message: 'Bad credentials' },
        {
          status: 401,
          headers: {
            'x-ratelimit-limit': '60',
            'x-ratelimit-remaining': '59',
            'x-ratelimit-reset': String(RESET),
          },
        },
      ),
    );
    const client = clientWith(github.fetch);

    const error = await failure(client.query(QUERY));

    expect(error.kind).toBe('bad_credentials');
    expect(error.status).toBe(401);
    expect(String(error)).not.toContain(TOKEN);
    expect(client.rateLimit()).toBeNull();
  });

  it.each([
    {
      reason: 'no points left',
      status: 403,
      headers: rateLimitHeaders(0),
      message: 'API rate limit exceeded',
      wait: 600,
    },
    {
      reason: 'a retry-after header',
      status: 429,
      headers: { 'retry-after': '30' },
      message: 'Too many requests',
      wait: 30,
    },
    {
      reason: 'a secondary rate limit message',
      status: 403,
      headers: {},
      message: 'You have exceeded a secondary rate limit.',
      wait: 60,
    },
  ])('reports a rate limit from $reason', async ({ status, headers, message, wait }) => {
    const github = fakeFetch(jsonResponse({ message }, { status, headers }));

    const error = await failure(clientWith(github.fetch).query(QUERY));

    expect(error.kind).toBe('rate_limited');
    expect(error.status).toBe(status);
    expect(error.retryAfterSeconds).toBe(wait);
  });

  it.each([
    { status: 403, response: () => jsonResponse({ message: 'Forbidden' }, { status: 403 }) },
    { status: 502, response: () => new Response('<html>Bad gateway</html>', { status: 502 }) },
  ])('reports status $status as an upstream failure', async ({ status, response }) => {
    const error = await failure(clientWith(fakeFetch(response()).fetch).query(QUERY));

    expect(error.kind).toBe('upstream');
    expect(error.status).toBe(status);
  });

  it('reports a network failure as an upstream failure', async () => {
    const cause = new TypeError('fetch failed');

    const error = await failure(clientWith(fakeFetch(cause).fetch).query(QUERY));

    expect(error.kind).toBe('upstream');
    expect(error.message).toBe('Could not reach GitHub.');
    expect(error.cause).toBe(cause);
  });

  it('gives up when GitHub does not answer in time', async () => {
    const hanging: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          return;
        }
        signal.addEventListener('abort', () => reject(signal.reason as Error));
      });
    const client = createGitHubClient({ token: TOKEN, fetch: hanging, timeoutMs: 20 });

    const error = await failure(client.query(QUERY));

    expect(error.kind).toBe('upstream');
    expect(error.message).toBe('GitHub did not answer within 20 ms.');
  });

  it.each([
    { problem: 'is not JSON', response: () => new Response('not json', { status: 200 }) },
    { problem: 'is not an object', response: () => jsonResponse('just a string') },
    { problem: 'has no data', response: () => jsonResponse({ data: null }) },
  ])('reports a response that $problem as an upstream failure', async ({ response }) => {
    const error = await failure(clientWith(fakeFetch(response()).fetch).query(QUERY));

    expect(error.kind).toBe('upstream');
  });

  it('reports a missing user as not found, with the path GitHub gave', async () => {
    const message = "Could not resolve to a User with the login of 'nobody'.";
    const github = fakeFetch(
      jsonResponse({
        data: { user: null },
        errors: [{ type: 'NOT_FOUND', path: ['user'], message }],
      }),
    );

    const error = await failure(clientWith(github.fetch).query(QUERY));

    expect(error.kind).toBe('not_found');
    expect(error.path).toEqual(['user']);
    expect(error.message).toBe(message);
  });

  it.each([
    {
      when: 'its type says so and the reset time is known',
      errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }],
      headers: rateLimitHeaders(0),
      wait: 600,
    },
    {
      when: 'its type says so and the reset time is unknown',
      errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }],
      headers: {},
      wait: 60,
    },
    {
      when: 'only its message says so',
      errors: [{ message: 'You have exceeded a secondary rate limit.' }],
      headers: {},
      wait: 60,
    },
    {
      when: 'no points are left',
      errors: [{ message: 'Something went wrong.' }],
      headers: rateLimitHeaders(0),
      wait: 600,
    },
  ])('reports a GraphQL error as a rate limit when $when', async ({ errors, headers, wait }) => {
    const github = fakeFetch(jsonResponse({ errors }, { headers }));

    const error = await failure(clientWith(github.fetch).query(QUERY));

    expect(error.kind).toBe('rate_limited');
    expect(error.retryAfterSeconds).toBe(wait);
  });

  it('reports other GraphQL errors as upstream failures with their messages', async () => {
    const github = fakeFetch(
      jsonResponse({ errors: [{ message: "Field 'nope' doesn't exist on type 'Query'" }] }),
    );

    const error = await failure(clientWith(github.fetch).query('{ nope }'));

    expect(error.kind).toBe('upstream');
    expect(error.message).toBe(
      "GitHub reported an error: Field 'nope' doesn't exist on type 'Query'",
    );
  });
});

describe('clientFromEnv', () => {
  it.each([
    ['no token is set', {}],
    ['the token is blank', { GITHUB_TOKEN: '  ' }],
  ])('gives no client when %s', (_, env) => {
    expect(clientFromEnv(env)()).toBeNull();
  });

  it('makes one client from GITHUB_TOKEN and shares it', () => {
    const github = clientFromEnv({ GITHUB_TOKEN: TOKEN });

    const first = github();

    expect(first).not.toBeNull();
    expect(github()).toBe(first);
  });
});
