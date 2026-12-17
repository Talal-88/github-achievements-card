import type { GitHubClient } from '../github/client.js';
import { GitHubError } from '../github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  type BadgeCountsData,
  type CommitMessages,
  type MergeAndReviewRequests,
  type OpenedAndClosed,
} from '../github/queries.js';
import { tierProgress, type TierProgress } from './progress.js';
import {
  ONCE_BADGES,
  TIERED_BADGES,
  type OnceBadge,
  type OnceBadgeId,
  type TieredBadge,
  type TieredBadgeId,
} from './rules.js';

/** The numbers behind the badges for one user. */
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
  /**
   * For each one-time badge, whether the user's recent public activity shows what earns it. A
   * guess, as docs/badges.md explains.
   */
  likelyEarned: Record<OnceBadgeId, boolean>;
}

/** A badge and how far the user is toward its next tier. */
export interface BadgeProgress {
  badge: TieredBadge;
  progress: TierProgress;
  /** True when the count is an estimate, which the card marks with "~". */
  estimate: boolean;
}

/** A one-time badge and whether the user likely earned it. */
export interface OnceBadgeStatus {
  badge: OnceBadge;
  likelyEarned: boolean;
}

/**
 * A Co-authored-by trailer on a line of its own, with an email in angle brackets. GitHub reads the
 * email to find the co-author's account.
 */
const CO_AUTHOR_TRAILER = /^co-authored-by:[^\n<]*<[^\s<>@]+@[^\s<>]+>\s*$/im;

/** Quickdraw needs an issue or pull request closed within 5 minutes of being opened. */
const QUICKDRAW_LIMIT_MS = 5 * 60 * 1000;

/** Who a review can be asked from for YOLO to count: a person or a team, not a bot. */
const REVIEWER_TYPES = new Set(['User', 'Team']);

/** The one-time badges in the order the card shows them. */
const ONCE_BADGE_ORDER: readonly OnceBadgeId[] = ['quickdraw', 'yolo', 'public-sponsor'];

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
  const { user } = data;
  if (user === null) {
    throw new GitHubError('not_found', `No GitHub user is called ${login}.`, { path: ['user'] });
  }
  const top = user.topRepository.nodes[0];
  return {
    login: user.login,
    mergedPullRequests: data.mergedPullRequests.issueCount,
    topRepositoryStars: top?.stargazerCount ?? 0,
    topRepository: top?.nameWithOwner ?? null,
    acceptedAnswers: user.acceptedAnswers.totalCount,
    coAuthoredPullRequests: data.mergedPullRequests.nodes.filter(hasCoAuthoredCommit).length,
    likelyEarned: {
      quickdraw: [...data.closedIssues.nodes, ...data.closedPullRequests.nodes].some(closedQuickly),
      yolo: data.mergedWithoutReview.nodes.some((pr) => mergedBeforeReview(pr, user.login)),
      'public-sponsor': user.sponsorships.nodes.some(
        ({ privacyLevel }) => privacyLevel === 'PUBLIC',
      ),
    },
  };
}

function hasCoAuthoredCommit(pullRequest: CommitMessages): boolean {
  const commits = pullRequest.commits?.nodes ?? [];
  return commits.some(({ commit }) => namesCoAuthor(commit.messageBody));
}

/** Whether an issue or pull request was closed within 5 minutes of being opened. */
function closedQuickly({ createdAt, closedAt }: OpenedAndClosed): boolean {
  if (createdAt === undefined || closedAt === undefined || closedAt === null) {
    return false;
  }
  const openFor = Date.parse(closedAt) - Date.parse(createdAt);
  return openFor >= 0 && openFor <= QUICKDRAW_LIMIT_MS;
}

/**
 * Whether the user merged a pull request after asking a person or a team for a review. The search
 * only finds pull requests that nobody reviewed, so the merge came before any review.
 */
function mergedBeforeReview(pullRequest: MergeAndReviewRequests, login: string): boolean {
  if (pullRequest.mergedBy?.login.toLowerCase() !== login.toLowerCase()) {
    return false;
  }
  const requests = pullRequest.reviewRequests?.nodes ?? [];
  return requests.some(({ requestedReviewer }) => {
    return requestedReviewer != null && REVIEWER_TYPES.has(requestedReviewer.__typename);
  });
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

/** Whether the user likely earned each one-time badge, in the order the card shows them. */
export function onceBadgeStatus(counts: BadgeCounts): OnceBadgeStatus[] {
  return ONCE_BADGE_ORDER.map((id) => {
    return { badge: ONCE_BADGES[id], likelyEarned: counts.likelyEarned[id] };
  });
}

function progressFor(id: TieredBadgeId, count: number, estimate = false): BadgeProgress {
  const badge = TIERED_BADGES[id];
  return { badge, progress: tierProgress(count, badge.tiers), estimate };
}
