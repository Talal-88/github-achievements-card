import type { GitHubClient } from '../github/client.js';
import { createTtlCache, type TtlCache } from '../lib/memo.js';
import { freeIssues } from './filters.js';
import { fetchTopLanguages, type UserLanguages } from './languages.js';
import { samplePullRequests } from './sample.js';
import { scoreRepository, type Grade, type RepositoryScore } from './score.js';
import { searchIssues, toFoundIssue, type FoundIssue } from './search.js';

/**
 * The most repositories one answer grades. Each costs about half a point, and five go in one
 * request, so ten keep an answer to two requests of grading.
 */
export const MAX_SCORED_REPOSITORIES = 10;

const HOUR_MS = 60 * 60 * 1000;

/**
 * What the finder keeps in memory between requests: repository grades for a day, since they
 * change slowly, and each user's languages for 6 hours.
 */
export interface FinderCaches {
  scores: TtlCache<RepositoryScore>;
  languages: TtlCache<UserLanguages>;
}

export function createFinderCaches(): FinderCaches {
  return {
    scores: createTtlCache({ ttlMs: 24 * HOUR_MS, maxEntries: 5000 }),
    languages: createTtlCache({ ttlMs: 6 * HOUR_MS, maxEntries: 5000 }),
  };
}

/** The order issues are listed in, by their repository's grade. */
const GRADE_ORDER: readonly Grade[] = ['good', 'slow', 'unknown', 'unlikely'];

/** A free issue and its repository's grade. */
export interface ScoredIssue extends FoundIssue {
  score: RepositoryScore;
}

/** What GET /api/issues sends. */
export interface FinderResult {
  user: string;
  languages: string[];
  issues: ScoredIssue[];
  /** How many issues were left out because their repository is unlikely to merge. */
  hidden: number;
}

export interface FinderOptions {
  /** The languages to search. Empty to search the user's top languages. */
  languages: readonly string[];
  /** The most issues to list. */
  limit: number;
  /** List issues from repositories graded `unlikely` too, at the end. */
  includeUnlikely: boolean;
  /** The current time in milliseconds since 1970, for the time limits. */
  now: number;
  /** Grades and languages kept from earlier requests. Without it, nothing is kept. */
  caches?: FinderCaches;
}

/**
 * Finds open issues in the user's languages that are still free, and grades their repositories.
 * Issues from the best graded repositories come first, then the most recently updated. Only
 * issues from the first MAX_SCORED_REPOSITORIES repositories, in that order, are listed.
 *
 * It takes a request for the user's languages, which also checks that the user exists, one for
 * the searches, and up to two for the grades. Languages and grades in `caches` are not asked for
 * again. Throws like the functions it calls.
 */
export async function findIssues(
  client: GitHubClient,
  login: string,
  { languages, limit, includeUnlikely, now, caches = createFinderCaches() }: FinderOptions,
): Promise<FinderResult> {
  const userKey = login.toLowerCase();
  let user = caches.languages.get(userKey, now);
  if (user === undefined) {
    user = await fetchTopLanguages(client, login);
    caches.languages.set(userKey, user, now);
  }
  const searched = languages.length > 0 ? [...languages] : user.languages;
  const free = freeIssues(await searchIssues(client, user.login, searched), now);

  const repositories = [...new Set(free.map(({ repository }) => repository.nameWithOwner))].slice(
    0,
    MAX_SCORED_REPOSITORIES,
  );
  const scores = new Map<string, RepositoryScore>();
  for (const repository of repositories) {
    const cached = caches.scores.get(repository.toLowerCase(), now);
    if (cached !== undefined) {
      scores.set(repository, cached);
    }
  }
  const missing = repositories.filter((repository) => !scores.has(repository));
  for (const [repository, sample] of await samplePullRequests(client, missing, now)) {
    const score = scoreRepository(sample);
    scores.set(repository, score);
    caches.scores.set(repository.toLowerCase(), score, now);
  }

  const scored = free.flatMap((issue) => {
    const score = scores.get(issue.repository.nameWithOwner);
    return score === undefined ? [] : [{ ...toFoundIssue(issue), score }];
  });
  // Array.prototype.sort is stable, so issues with the same grade stay newest first.
  scored.sort((a, b) => GRADE_ORDER.indexOf(a.score.grade) - GRADE_ORDER.indexOf(b.score.grade));
  const shown = includeUnlikely ? scored : scored.filter(({ score }) => score.grade !== 'unlikely');
  return {
    user: user.login,
    languages: searched,
    issues: shown.slice(0, limit),
    hidden: scored.length - shown.length,
  };
}
