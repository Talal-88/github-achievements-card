import type { GitHubClient } from '../github/client.js';
import { freeIssues } from './filters.js';
import { fetchTopLanguages } from './languages.js';
import { searchIssues, toFoundIssue, type FoundIssue } from './search.js';

/** What GET /api/issues sends: whose issues they are, the languages searched and the issues. */
export interface FinderResult {
  user: string;
  languages: string[];
  issues: FoundIssue[];
}

export interface FinderOptions {
  /** The languages to search. Empty to search the user's top languages. */
  languages: readonly string[];
  /** The most issues to list. */
  limit: number;
  /** The current time in milliseconds since 1970, for the time limits of the checks. */
  now: number;
}

/**
 * Finds open issues in the user's languages that are still free, the most recently updated first.
 * It takes two requests: one for the user's languages, which also checks that the user exists,
 * and one for the searches. Throws like fetchTopLanguages and searchIssues.
 */
export async function findIssues(
  client: GitHubClient,
  login: string,
  { languages, limit, now }: FinderOptions,
): Promise<FinderResult> {
  const user = await fetchTopLanguages(client, login);
  const searched = languages.length > 0 ? [...languages] : user.languages;
  const found = await searchIssues(client, user.login, searched);
  const issues = freeIssues(found, now).slice(0, limit).map(toFoundIssue);
  return { user: user.login, languages: searched, issues };
}
