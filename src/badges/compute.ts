import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  type BadgeCountsData,
  type CommitMessages,
} from '../github/queries.js';
import { tierProgress, type TierProgress } from './progress.js';
import { TIERED_BADGES, type TieredBadge, type TieredBadgeId } from './rules.js';

/** The numbers behind the tiered badges for one user. */
export interface BadgeCounts {
  /** The login as GitHub spells it, which may differ in case from what was asked for. */
  login: string;
  /** Pull requests the user opened that were merged, in public repositories. */
  mergedPullRequests: number;
  /** Stars on the user's most-starred public repository that they own and that is not a fork. */
  topRepositoryStars: number;
  /** That repository as owner/name, or null when the user has none. */
  topRepository: string | null;
  /** The user's discussion comments that were marked as the answer. */
  acceptedAnswers: number;
  /**
   * Of the user's latest merged pull requests, up to CO_AUTHOR_SAMPLE, the ones with a commit that
   * names a co-author. An estimate, as docs/badges.md explains.
   */
  coAuthoredPullRequests: number;
}

/** A badge and how far the user is toward its next tier. */
export interface BadgeProgress {
  badge: TieredBadge;
  progress: TierProgress;
  /** True when the count is an estimate, which the card marks with "~". */
  estimate: boolean;
}

/**
 * A Co-authored-by trailer on a line of its own, with an email in angle brackets. GitHub reads the
 * email to find the co-author's account.
 */
const CO_AUTHOR_TRAILER = /^co-authored-by:[^\n<]*<[^\s<>@]+@[^\s<>]+>\s*$/im;

/** Whether a commit message names a co-author with a Co-authored-by trailer. */
export function namesCoAuthor(message: string): boolean {
  return CO_AUTHOR_TRAILER.test(message);
}

/**
 * Fetches the counts in one request. Throws a TypeError for a login that cannot be a GitHub
 * username, and a GitHubError when the user does not exist or GitHub fails.
 */
export async function fetchBadgeCounts(client: GitHubClient, login: string): Promise<BadgeCounts> {
  const data = await client.query<BadgeCountsData>(BADGE_COUNTS_QUERY, badgeCountsVariables(login));
  if (data.user === null) {
    throw new GitHubError('not_found', `No GitHub user is called ${login}.`, { path: ['user'] });
  }
  const top = data.user.topRepository.nodes[0];
  return {
    login: data.user.login,
    mergedPullRequests: data.mergedPullRequests.issueCount,
    topRepositoryStars: top?.stargazerCount ?? 0,
    topRepository: top?.nameWithOwner ?? null,
    acceptedAnswers: data.user.acceptedAnswers.totalCount,
    coAuthoredPullRequests: data.mergedPullRequests.nodes.filter(hasCoAuthoredCommit).length,
  };
}

function hasCoAuthoredCommit(pullRequest: CommitMessages): boolean {
  const commits = pullRequest.commits?.nodes ?? [];
  return commits.some(({ commit }) => namesCoAuthor(commit.messageBody));
}

/** Progress toward each tiered badge, in the order the card shows them. */
export function badgeProgress(counts: BadgeCounts): BadgeProgress[] {
  return [
    progressFor('pull-shark', counts.mergedPullRequests),
    progressFor('starstruck', counts.topRepositoryStars),
    progressFor('galaxy-brain', counts.acceptedAnswers),
    progressFor('pair-extraordinaire', counts.coAuthoredPullRequests, true),
  ];
}

function progressFor(id: TieredBadgeId, count: number, estimate = false): BadgeProgress {
  const badge = TIERED_BADGES[id];
  return { badge, progress: tierProgress(count, badge.tiers), estimate };
}
