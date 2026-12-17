import type { IssueNode, TimelineNode } from '../../src/github/queries.js';

/** The time the finder tests treat as now. */
export const NOW = Date.parse('2026-12-17T12:00:00Z');

/** The time this many days before NOW, as GitHub writes it. */
export function daysAgo(days: number): string {
  return new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();
}

/** A free issue in octo/repo, updated a day ago, with whatever the test changes. */
export function issueNode(number: number, changes: Partial<IssueNode> = {}): IssueNode {
  return {
    number,
    title: `Issue ${number}`,
    url: `https://github.com/octo/repo/issues/${number}`,
    updatedAt: daysAgo(1),
    repository: { nameWithOwner: 'octo/repo', isArchived: false, pushedAt: daysAgo(2) },
    labels: { nodes: [{ name: 'good first issue' }] },
    assignees: { totalCount: 0 },
    closingPullRequests: { nodes: [] },
    recentActivity: { nodes: [] },
    ...changes,
  };
}

/** A comment written this many days before NOW. */
export function comment(body: string, days: number): TimelineNode {
  return { createdAt: daysAgo(days), body };
}

/** A mention from a pull request in this state, this many days before NOW. */
export function mention(state: 'OPEN' | 'CLOSED' | 'MERGED', days: number): TimelineNode {
  return { createdAt: daysAgo(days), source: { state } };
}
