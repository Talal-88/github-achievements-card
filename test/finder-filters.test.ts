import { describe, expect, it } from 'vitest';
import { FREE_RULES, freeIssues, whyTaken } from '../src/finder/filters.js';
import type { IssueNode, IssueSearchData } from '../src/github/queries.js';
import { loadFixture } from './helpers/fixtures.js';
import { comment, daysAgo, issueNode, mention, NOW } from './helpers/issues.js';

const repository = { nameWithOwner: 'octo/repo', isArchived: false, pushedAt: daysAgo(2) };

describe('whyTaken', () => {
  it('finds nothing wrong with a free issue', () => {
    const activity = { nodes: [comment('This still happens.', 1), mention('MERGED', 3)] };

    expect(whyTaken(issueNode(1, { recentActivity: activity }), NOW)).toBeNull();
  });

  it('finds an issue someone is assigned to', () => {
    expect(whyTaken(issueNode(1, { assignees: { totalCount: 1 } }), NOW)).toBe('assigned');
  });

  it('finds an open pull request that will close the issue', () => {
    const closing = { nodes: [{ state: 'OPEN' as const }] };

    expect(whyTaken(issueNode(1, { closingPullRequests: closing }), NOW)).toBe('pull_request');
  });

  it(`finds an open pull request that mentioned the issue in the last ${FREE_RULES.pullRequestDays} days`, () => {
    const recent = issueNode(1, { recentActivity: { nodes: [mention('OPEN', 29)] } });
    const old = issueNode(2, { recentActivity: { nodes: [mention('OPEN', 31)] } });
    const closed = issueNode(3, { recentActivity: { nodes: [mention('CLOSED', 1), {}] } });

    expect(whyTaken(recent, NOW)).toBe('pull_request');
    expect(whyTaken(old, NOW)).toBeNull();
    expect(whyTaken(closed, NOW)).toBeNull();
  });

  it('finds an archived repository', () => {
    const archived = { ...repository, isArchived: true };

    expect(whyTaken(issueNode(1, { repository: archived }), NOW)).toBe('archived');
  });

  it(`finds a repository with no push in ${FREE_RULES.inactiveDays} days, or none at all`, () => {
    const quiet = issueNode(1, { repository: { ...repository, pushedAt: daysAgo(91) } });
    const never = issueNode(2, { repository: { ...repository, pushedAt: null } });
    const lately = issueNode(3, { repository: { ...repository, pushedAt: daysAgo(89) } });

    expect(whyTaken(quiet, NOW)).toBe('inactive');
    expect(whyTaken(never, NOW)).toBe('inactive');
    expect(whyTaken(lately, NOW)).toBeNull();
  });

  it(`finds a claim in a comment from the last ${FREE_RULES.claimDays} days`, () => {
    const recent = issueNode(1, { recentActivity: { nodes: [comment('Can I take this?', 13)] } });
    const old = issueNode(2, { recentActivity: { nodes: [comment('Can I take this?', 15)] } });

    expect(whyTaken(recent, NOW)).toBe('claimed');
    expect(whyTaken(old, NOW)).toBeNull();
  });
});

describe('freeIssues', () => {
  it('keeps the free issues in their order', () => {
    const issues = [
      issueNode(1),
      issueNode(2, { assignees: { totalCount: 1 } }),
      issueNode(3),
      issueNode(4, { recentActivity: { nodes: [comment('/assign', 0)] } }),
    ];

    expect(freeIssues(issues, NOW).map(({ number }) => number)).toEqual([1, 3]);
  });

  it('drops some real recorded issues and keeps the others', () => {
    const recorded = loadFixture('issue-search');
    const data = (recorded.body as { data: IssueSearchData }).data;
    const issues = [...(data.search0?.nodes ?? []), ...(data.search1?.nodes ?? [])] as IssueNode[];
    const recordedNow = Date.parse(`${recorded.recordedAt}T12:00:00Z`);

    const free = freeIssues(issues, recordedNow);

    expect(free.length).toBeGreaterThan(0);
    expect(free.length).toBeLessThan(issues.length);
    for (const issue of free) {
      expect(issue.assignees.totalCount).toBe(0);
      expect(issue.repository.isArchived).toBe(false);
    }
  });
});
