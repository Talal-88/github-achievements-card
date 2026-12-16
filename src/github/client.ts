import { VERSION } from '../version.js';
import { GitHubError } from './errors.js';

/** Every query is a POST to this one endpoint. */
export const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

/**
 * Points the client leaves unused in each rate limit window. Each running copy of the app only
 * sees its own requests, and the limit is shared with the token owner's other tools, so stopping
 * early keeps the limit from running out completely.
 */
export const DEFAULT_RESERVE = 500;

/** GitHub stops a GraphQL query after 10 seconds, so waiting longer than that is pointless. */
export const DEFAULT_TIMEOUT_MS = 10_000;

/** How long to wait after a secondary rate limit that names no time, as GitHub's docs advise. */
const DEFAULT_RETRY_SECONDS = 60;

const USER_AGENT = `github-achievements-card/${VERSION}`;

/** The rate limit window, as GitHub reported it in the headers of the latest response. */
export interface RateLimit {
  limit: number;
  remaining: number;
  used: number;
  /** When the window resets, in milliseconds since 1970. */
  resetAt: number;
}

export interface GitHubClientOptions {
  /** A read-only token. A fine-grained token with access to public repositories is enough. */
  token: string;
  /** The fetch to use. Tests pass a fake one, so they never call the network. */
  fetch?: typeof fetch;
  /** Stop calling GitHub while fewer points than this remain, until the window resets. */
  reserve?: number;
  /** How long to wait for GitHub before giving up, in milliseconds. */
  timeoutMs?: number;
  /** The current time in milliseconds since 1970. Tests pass a fixed clock. */
  now?: () => number;
}

export interface GitHubClient {
  /** Sends a GraphQL query and returns its data. Throws a GitHubError when anything goes wrong. */
  query<T>(document: string, variables?: Record<string, unknown>): Promise<T>;
  /** The rate limit from the latest response, or null before the first one. */
  rateLimit(): RateLimit | null;
}

interface GraphQLError {
  type?: string;
  message: string;
  path?: (string | number)[];
}

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: GraphQLError[];
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const {
    token,
    fetch: fetchFn = fetch,
    reserve = DEFAULT_RESERVE,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    now = () => Date.now(),
  } = options;
  if (!token) {
    throw new Error('A GitHub token is required. Set GITHUB_TOKEN as .env.example explains.');
  }

  let latest: RateLimit | null = null;
  /** After GitHub says to wait, no request goes out before this time, in milliseconds. */
  let blockedUntil = 0;

  /** Remembers how long GitHub asked the app to wait, and returns the error to throw. */
  function rateLimited(headers: Headers, current: RateLimit | null, status: number): GitHubError {
    const nowMs = now();
    const retryAfterSeconds = waitSeconds(headers, current, nowMs);
    blockedUntil = nowMs + retryAfterSeconds * 1000;
    return new GitHubError('rate_limited', 'GitHub rate limit reached.', {
      status,
      retryAfterSeconds,
    });
  }

  async function query<T>(document: string, variables: Record<string, unknown> = {}): Promise<T> {
    const startMs = now();
    if (startMs < blockedUntil) {
      throw new GitHubError('rate_limited', 'GitHub asked the app to wait before calling again.', {
        retryAfterSeconds: secondsUntil(blockedUntil, startMs),
      });
    }
    if (latest && latest.remaining < reserve && startMs < latest.resetAt) {
      throw new GitHubError(
        'rate_limited',
        `Only ${latest.remaining} GitHub API points are left, which is below the reserve of ${reserve}.`,
        { retryAfterSeconds: secondsUntil(latest.resetAt, startMs) },
      );
    }

    let response: Response;
    try {
      response = await fetchFn(GITHUB_GRAPHQL_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'user-agent': USER_AGENT,
        },
        body: JSON.stringify({ query: document, variables }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new GitHubError(
        'upstream',
        timedOut ? `GitHub did not answer within ${timeoutMs} ms.` : 'Could not reach GitHub.',
        { cause: error },
      );
    }

    const { status, headers } = response;
    // Checked before reading the rate limit: a rejected token comes with the much lower limit
    // for anonymous requests, which is not this token's limit.
    if (status === 401) {
      throw new GitHubError(
        'bad_credentials',
        'GitHub rejected the token. It may be wrong, expired or revoked.',
        { status },
      );
    }
    const current = readRateLimit(headers);
    latest = current ?? latest;

    if (status === 403 || status === 429) {
      const text = await response.text().catch(() => '');
      if (status === 429 || isRateLimit(headers, current, text)) {
        throw rateLimited(headers, current, status);
      }
      throw new GitHubError('upstream', `GitHub refused the request with status ${status}.`, {
        status,
      });
    }
    if (!response.ok) {
      throw new GitHubError('upstream', `GitHub answered with status ${status}.`, { status });
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw new GitHubError('upstream', 'GitHub sent a response that is not JSON.', {
        status,
        cause: error,
      });
    }
    if (typeof body !== 'object' || body === null) {
      throw new GitHubError('upstream', 'GitHub sent an unexpected response.', { status });
    }
    const { data, errors } = body as GraphQLResponse<T>;
    if (errors && errors.length > 0) {
      const messages = errors.map((error) => error.message).join(' ');
      const limited =
        errors.some((error) => error.type === 'RATE_LIMITED') ||
        isRateLimit(headers, current, messages);
      if (limited) {
        throw rateLimited(headers, current, status);
      }
      const notFound = errors.find((error) => error.type === 'NOT_FOUND');
      if (notFound) {
        throw new GitHubError('not_found', notFound.message, { status, path: notFound.path });
      }
      throw new GitHubError('upstream', `GitHub reported an error: ${messages}`, { status });
    }
    if (data === undefined || data === null) {
      throw new GitHubError('upstream', 'GitHub sent no data.', { status });
    }
    return data;
  }

  return { query, rateLimit: () => latest };
}

/**
 * The app's GitHub client, made on first use from GITHUB_TOKEN. Every request shares it, so the
 * rate limit that one request sees protects the next. It is null when no token is set.
 */
export function clientFromEnv(
  env: Record<string, string | undefined> = process.env,
): () => GitHubClient | null {
  let client: GitHubClient | null | undefined;
  return () => {
    if (client === undefined) {
      const token = env.GITHUB_TOKEN?.trim();
      client = token ? createGitHubClient({ token }) : null;
    }
    return client;
  };
}

/** Reads GitHub's rate limit headers, or returns null when they are missing. */
function readRateLimit(headers: Headers): RateLimit | null {
  const limit = wholeNumber(headers.get('x-ratelimit-limit'));
  const remaining = wholeNumber(headers.get('x-ratelimit-remaining'));
  const reset = wholeNumber(headers.get('x-ratelimit-reset'));
  if (limit === null || remaining === null || reset === null) {
    return null;
  }
  const used = wholeNumber(headers.get('x-ratelimit-used')) ?? limit - remaining;
  return { limit, remaining, used, resetAt: reset * 1000 };
}

/**
 * Whether a refusal or an error is about rate limits. GitHub reports a used-up hourly limit with
 * status 200, an error and `x-ratelimit-remaining: 0`. A secondary limit comes with status 200 or
 * 403, a message that says so and sometimes `retry-after`.
 */
function isRateLimit(headers: Headers, current: RateLimit | null, message: string): boolean {
  return headers.has('retry-after') || current?.remaining === 0 || /rate limit/i.test(message);
}

/**
 * How long to wait after a rate limit, as GitHub's docs advise: `retry-after` if it is set, the
 * reset time if no points are left, and otherwise at least a minute.
 */
function waitSeconds(headers: Headers, current: RateLimit | null, nowMs: number): number {
  const retryAfter = wholeNumber(headers.get('retry-after'));
  if (retryAfter !== null) {
    return retryAfter;
  }
  if (current !== null && current.remaining === 0) {
    return secondsUntil(current.resetAt, nowMs);
  }
  return DEFAULT_RETRY_SECONDS;
}

function wholeNumber(value: string | null): number | null {
  const trimmed = value?.trim() ?? '';
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function secondsUntil(timeMs: number, nowMs: number): number {
  return Math.max(1, Math.ceil((timeMs - nowMs) / 1000));
}
