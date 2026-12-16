import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  type BadgeCountsData,
} from '../github/queries.js';
import { tierProgress, type TierProgress } from './progress.js';
import { TIERED_BADGES, type TieredBadge, type TieredBadgeId } from './rules.js';

/** The numbers behind Pull Shark, Starstruck and Galaxy Brain for one user. */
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
}

/** A badge and how far the user is toward its next tier. */
export interface BadgeProgress {
  badge: TieredBadge;
  progress: TierProgress;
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
  };
}

/** Progress toward each badge the counts cover, in the order the card shows them. */
export function badgeProgress(counts: BadgeCounts): BadgeProgress[] {
  return [
    progressFor('pull-shark', counts.mergedPullRequests),
    progressFor('starstruck', counts.topRepositoryStars),
    progressFor('galaxy-brain', counts.acceptedAnswers),
  ];
}

function progressFor(id: TieredBadgeId, count: number): BadgeProgress {
  const badge = TIERED_BADGES[id];
  return { badge, progress: tierProgress(count, badge.tiers) };
}
