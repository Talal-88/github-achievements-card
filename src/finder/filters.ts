import type { IssueNode, TimelineNode } from '../github/queries.js';
import { claimsIssue } from './claims.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The time limits behind the checks, in days. */
export const FREE_RULES = {
  /** A claim in a comment this recent means someone is on it. */
  claimDays: 14,
  /** An open pull request that mentioned the issue this recently may be fixing it. */
  pullRequestDays: 30,
  /** A repository with no push for this long is likely not taking contributions. */
  inactiveDays: 90,
} as const;

/** Why an issue is not free. */
export type TakenReason = 'assigned' | 'pull_request' | 'archived' | 'inactive' | 'claimed';

/**
 * Why an issue is not free to work on, or null when it is. The search already asked for issues
 * that are open, unassigned and without a linked pull request, but its index can lag behind, so
 * those are checked again, together with what the search cannot see.
 */
export function whyTaken(issue: IssueNode, now: number): TakenReason | null {
  const since = (days: number): number => now - days * DAY_MS;
  const activity = issue.recentActivity.nodes;
  if (issue.assignees.totalCount > 0) {
    return 'assigned';
  }
  if (
    issue.closingPullRequests.nodes.some(({ state }) => state === 'OPEN') ||
    activity.some((item) => isOpenPullRequestMention(item, since(FREE_RULES.pullRequestDays)))
  ) {
    return 'pull_request';
  }
  if (issue.repository.isArchived) {
    return 'archived';
  }
  const pushedAt = Date.parse(issue.repository.pushedAt ?? '');
  if (!(pushedAt >= since(FREE_RULES.inactiveDays))) {
    return 'inactive';
  }
  if (activity.some((item) => isClaim(item, since(FREE_RULES.claimDays)))) {
    return 'claimed';
  }
  return null;
}

/** The issues that are still free, in the same order. */
export function freeIssues(issues: readonly IssueNode[], now: number): IssueNode[] {
  return issues.filter((issue) => whyTaken(issue, now) === null);
}

function isOpenPullRequestMention(item: TimelineNode, after: number): boolean {
  return item.source?.state === 'OPEN' && Date.parse(item.createdAt ?? '') >= after;
}

function isClaim(item: TimelineNode, after: number): boolean {
  return (
    item.body !== undefined && Date.parse(item.createdAt ?? '') >= after && claimsIssue(item.body)
  );
}
