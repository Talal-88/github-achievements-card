import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import type { ErrorCode } from '../lib/errors.js';
import { isValidLanguage, isValidLogin } from '../lib/validate.js';
import { truncate } from '../render/xml.js';
import { findIssues, type FinderCaches, type FinderResult } from './find.js';
import { TOP_LANGUAGE_COUNT } from './languages.js';

/** How many issues are listed when ?limit= is not given, and the most that can be asked for. */
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 30;

const UNAVAILABLE = 'GitHub could not be reached. Please try again later.';

/** Why a finder request failed, as the API and the page both report it. */
export interface FinderFailure {
  status: 400 | 404 | 429 | 502;
  code: ErrorCode;
  message: string;
  /** When GitHub said how long to wait after a rate limit. */
  retryAfterSeconds?: number;
}

/** What a finder request asks for, once checked. */
export interface FinderRequest {
  user: string;
  languages: string[];
  limit: number;
  includeUnlikely: boolean;
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; failure: FinderFailure };

/**
 * Checks a finder request: a username, up to 3 languages in `lang`, a `limit` from 1 to 30 and
 * `all` as true or false. `query` reads a query parameter. `defaultLimit` is used without `limit`.
 */
export function parseFinderRequest(
  user: string,
  query: (name: string) => string | undefined,
  defaultLimit = DEFAULT_LIMIT,
): Outcome<FinderRequest> {
  const fail = (code: ErrorCode, message: string): Outcome<FinderRequest> => {
    return { ok: false, failure: { status: 400, code, message } };
  };
  if (!isValidLogin(user)) {
    return fail(
      'invalid_username',
      user === ''
        ? 'Add ?user= and a GitHub username to the address.'
        : `"${truncate(user, 20)}" is not a valid GitHub username.`,
    );
  }
  const languages = parseLanguages(query('lang'));
  if (languages === null) {
    return fail(
      'invalid_language',
      `Give up to ${TOP_LANGUAGE_COUNT} language names separated by commas, such as lang=Go,Rust.`,
    );
  }
  const limit = parseLimit(query('limit'), defaultLimit);
  if (limit === null) {
    return fail('invalid_limit', `The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  }
  const all = query('all') ?? 'false';
  if (all !== 'true' && all !== 'false') {
    return fail('invalid_all', 'all must be true or false.');
  }
  return { ok: true, value: { user, languages, limit, includeUnlikely: all === 'true' } };
}

/**
 * Runs a checked finder request. Failures that need the server owner's attention, such as a
 * missing or rejected token, are logged, and the answer only says GitHub could not be reached.
 */
export async function runFinder(
  github: () => GitHubClient | null,
  request: FinderRequest,
  now: number,
  caches: FinderCaches,
): Promise<Outcome<FinderResult>> {
  const client = github();
  if (client === null) {
    console.error('GITHUB_TOKEN is not set, so the finder cannot reach GitHub.');
    return { ok: false, failure: unavailable() };
  }
  try {
    const { user, ...options } = request;
    return { ok: true, value: await findIssues(client, user, { ...options, now, caches }) };
  } catch (error) {
    return { ok: false, failure: failureFor(error, request.user) };
  }
}

function failureFor(error: unknown, user: string): FinderFailure {
  if (!(error instanceof GitHubError)) {
    console.error(error);
    return unavailable();
  }
  switch (error.kind) {
    case 'not_found':
      return { status: 404, code: 'user_not_found', message: `No GitHub user is called ${user}.` };
    case 'rate_limited':
      console.warn(`GitHub rate limit: ${error.message}`);
      return {
        status: 429,
        code: 'rate_limited',
        message: "GitHub's rate limit was reached. Please try again later.",
        ...(error.retryAfterSeconds === undefined
          ? {}
          : { retryAfterSeconds: error.retryAfterSeconds }),
      };
    case 'bad_credentials':
      console.error('GitHub rejected GITHUB_TOKEN. It may be wrong, expired or revoked.');
      return unavailable();
    case 'upstream':
      console.error(error);
      return unavailable();
  }
}

function unavailable(): FinderFailure {
  return { status: 502, code: 'upstream_error', message: UNAVAILABLE };
}

/**
 * The languages in ?lang=, without blanks or repeats: an empty list when it is missing or blank,
 * or null when it names too many or one that is not a language name.
 */
function parseLanguages(value: string | undefined): string[] | null {
  if (value === undefined) {
    return [];
  }
  const names = [...new Set(value.split(',').map((name) => name.trim()))].filter(Boolean);
  if (names.length > TOP_LANGUAGE_COUNT || !names.every(isValidLanguage)) {
    return null;
  }
  return names;
}

/** The number in ?limit=, the default when it is missing, or null when it is not allowed. */
function parseLimit(value: string | undefined, defaultLimit: number): number | null {
  if (value === undefined) {
    return defaultLimit;
  }
  if (!/^\d{1,2}$/.test(value)) {
    return null;
  }
  const limit = Number(value);
  return limit >= 1 && limit <= MAX_LIMIT ? limit : null;
}
