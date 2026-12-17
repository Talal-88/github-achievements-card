import { describe, expect, it } from 'vitest';
import { searchIssues, toFoundIssue } from '../src/finder/search.js';
import { createGitHubClient } from '../src/github/client.js';
import {
  ISSUES_PER_LANGUAGE,
  issueSearchQuery,
  issueSearchVariables,
  type IssueNode,
} from '../src/github/queries.js';
import { fakeFetch, jsonResponse } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

function clientAnswering(...responses: Response[]) {
  const github = fakeFetch(...responses);
  return { github, client: createGitHubClient({ token: 'test-token', fetch: github.fetch }) };
}

/** An issue in octo/repo updated at the given time. */
function issue(number: number, updatedAt: string): IssueNode {
  return {
    number,
    title: `Issue ${number}`,
    url: `https://github.com/octo/repo/issues/${number}`,
    updatedAt,
    repository: { nameWithOwner: 'octo/repo' },
    labels: { nodes: [{ name: 'good first issue' }] },
  };
}

describe('the issue search query', () => {
  it('searches open, unassigned issues with either label in each language', () => {
    expect(issueSearchVariables('octocat', ['TypeScript', 'C++'])).toEqual({
      search0:
        'is:issue is:open label:"good first issue","help wanted" language:"TypeScript" ' +
        'no:assignee -linked:pr archived:false -user:octocat sort:updated-desc',
      search1:
        'is:issue is:open label:"good first issue","help wanted" language:"C++" ' +
        'no:assignee -linked:pr archived:false -user:octocat sort:updated-desc',
    });
  });

  it('has one search for each language', () => {
    const query = issueSearchQuery(2);

    expect(query).toContain('query IssueSearch($search0: String!, $search1: String!)');
    expect(query).toContain(
      `search1: search(type: ISSUE, query: $search1, first: ${ISSUES_PER_LANGUAGE})`,
    );
    expect(query).not.toContain('search2');
  });

  it.each(['Type"Script', 'C language:x', 'Go\\', '', ' Rust'])(
    'refuses the language "%s", which could change the search',
    (language) => {
      expect(() => issueSearchVariables('octocat', [language])).toThrow(TypeError);
    },
  );

  it('refuses a login that could change the search', () => {
    expect(() => issueSearchVariables('octocat is:closed', ['Go'])).toThrow(TypeError);
  });
});

describe('searchIssues', () => {
  it('reads a real recorded response', async () => {
    const recorded = loadFixture('issue-search');
    const { github, client } = clientAnswering(fixtureResponse('issue-search'));

    const issues = await searchIssues(client, 'Talal-88', ['TypeScript', 'Python']);

    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.length).toBeLessThanOrEqual(2 * ISSUES_PER_LANGUAGE);
    expect(new Set(issues.map(({ url }) => url)).size).toBe(issues.length);
    const times = issues.map(({ updatedAt }) => Date.parse(updatedAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    for (const found of issues.map(toFoundIssue)) {
      expect(found.repo.split('/')[0]).not.toBe('Talal-88');
      expect(found.labels.some((label) => /good first issue|help wanted/i.test(label))).toBe(true);
    }
  });

  it('lists an issue found in two languages once, the newest first', async () => {
    const data = {
      search0: { nodes: [issue(1, '2026-12-01T00:00:00Z'), issue(2, '2026-12-03T00:00:00Z')] },
      search1: { nodes: [{}, issue(1, '2026-12-01T00:00:00Z'), issue(3, '2026-12-02T00:00:00Z')] },
      rateLimit: { cost: 1 },
    };
    const { client } = clientAnswering(jsonResponse({ data }));

    const issues = await searchIssues(client, 'octocat', ['Go', 'Rust']);

    expect(issues.map(({ number }) => number)).toEqual([2, 3, 1]);
  });

  it('does not call GitHub without languages', async () => {
    const { github, client } = clientAnswering();

    expect(await searchIssues(client, 'octocat', [])).toEqual([]);
    expect(github.calls).toHaveLength(0);
  });
});

describe('toFoundIssue', () => {
  it('gives the issue in the shape the API sends', () => {
    expect(toFoundIssue(issue(7, '2026-12-01T00:00:00Z'))).toEqual({
      repo: 'octo/repo',
      number: 7,
      title: 'Issue 7',
      url: 'https://github.com/octo/repo/issues/7',
      labels: ['good first issue'],
      updatedAt: '2026-12-01T00:00:00Z',
    });
  });
});
