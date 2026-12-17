import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import {
  LANGUAGES_QUERY,
  languagesVariables,
  type LanguagesData,
  type RepositoryLanguages,
} from '../github/queries.js';

/** How many languages the finder searches when the user does not pick any. */
export const TOP_LANGUAGE_COUNT = 3;

/** A user's login as GitHub spells it, and their top languages, the largest first. */
export interface UserLanguages {
  login: string;
  languages: string[];
}

/**
 * The languages with the most bytes across all the repositories, the largest first. Languages
 * with the same size are sorted by name, so the answer is always the same.
 */
export function topLanguages(
  repositories: readonly RepositoryLanguages[],
  count = TOP_LANGUAGE_COUNT,
): string[] {
  const bytes = new Map<string, number>();
  for (const { languages } of repositories) {
    for (const { size, node } of languages.edges) {
      bytes.set(node.name, (bytes.get(node.name) ?? 0) + size);
    }
  }
  return [...bytes]
    .sort(([nameA, sizeA], [nameB, sizeB]) => sizeB - sizeA || nameA.localeCompare(nameB))
    .slice(0, count)
    .map(([name]) => name);
}

/**
 * Fetches the user's top languages in one request. Throws a TypeError for a login that cannot be
 * a GitHub username, and a GitHubError when the user does not exist or GitHub fails.
 */
export async function fetchTopLanguages(
  client: GitHubClient,
  login: string,
): Promise<UserLanguages> {
  const data = await client.query<LanguagesData>(LANGUAGES_QUERY, languagesVariables(login));
  if (data.user === null) {
    throw new GitHubError('not_found', `No GitHub user is called ${login}.`, { path: ['user'] });
  }
  return { login: data.user.login, languages: topLanguages(data.user.repositories.nodes) };
}
