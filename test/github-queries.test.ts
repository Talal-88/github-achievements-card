import { describe, expect, it } from 'vitest';
import { createGitHubClient, type GitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  CO_AUTHOR_SAMPLE,
  QUICKDRAW_SAMPLE,
  YOLO_SAMPLE,
  type BadgeCountsData,
} from '../src/github/queries.js';
import { fakeFetch } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

/** A client whose fake fetch answers with a recorded GitHub response. */
function clientAnswering(fixture: string): GitHubClient {
  return createGitHubClient({
    token: 'test-token',
    fetch: fakeFetch(fixtureResponse(fixture)).fetch,
  });
}

describe('the badge counts query', () => {
  it('asks only for public data', () => {
    expect(BADGE_COUNTS_QUERY).toContain('privacy: PUBLIC');
    expect(BADGE_COUNTS_QUERY).toContain('privacyLevel');
    expect(badgeCountsVariables('octocat')).toEqual({
      login: 'octocat',
      mergedPullRequests: 'is:pr is:merged is:public author:octocat sort:created-desc',
      closedIssues: 'is:issue is:closed is:public author:octocat sort:created-desc',
      closedPullRequests: 'is:pr is:closed is:unmerged is:public author:octocat sort:created-desc',
      mergedWithoutReview: 'is:pr is:merged review:none is:public author:octocat sort:created-desc',
    });
  });

  it('says is:issue or is:pr in every search, which a fine-grained token needs', () => {
    const variables = badgeCountsVariables('octocat');
    const searches = [
      variables.mergedPullRequests,
      variables.closedIssues,
      variables.closedPullRequests,
      variables.mergedWithoutReview,
    ];

    for (const search of searches) {
      expect(search).toMatch(/(^| )is:(issue|pr) /);
    }
  });

  it('refuses anything that is not a GitHub username', () => {
    expect(() => badgeCountsVariables('octocat is:private')).toThrow(TypeError);
  });

  it('reads a real recorded response', async () => {
    const { variables } = loadFixture('badge-counts');

    const data = await clientAnswering('badge-counts').query<BadgeCountsData>(
      BADGE_COUNTS_QUERY,
      variables,
    );

    expect(data.user?.login).toBe(variables.login);
    expect(Number.isSafeInteger(data.mergedPullRequests.issueCount)).toBe(true);
    expect(Number.isSafeInteger(data.user?.acceptedAnswers.totalCount)).toBe(true);
    expect(data.user?.topRepository.nodes.length).toBeLessThanOrEqual(1);
    expect(data.mergedPullRequests.nodes.length).toBeLessThanOrEqual(CO_AUTHOR_SAMPLE);
    for (const pullRequest of data.mergedPullRequests.nodes) {
      for (const { commit } of pullRequest.commits?.nodes ?? []) {
        expect(typeof commit.messageBody).toBe('string');
      }
    }
    for (const closed of [data.closedIssues, data.closedPullRequests]) {
      expect(closed.nodes.length).toBeLessThanOrEqual(QUICKDRAW_SAMPLE);
      for (const { createdAt, closedAt } of closed.nodes) {
        expect(Date.parse(createdAt ?? '')).toBeLessThanOrEqual(Date.parse(closedAt ?? ''));
      }
    }
    expect(data.mergedWithoutReview.nodes.length).toBeLessThanOrEqual(YOLO_SAMPLE);
    for (const { privacyLevel } of data.user?.sponsorships.nodes ?? []) {
      expect(['PUBLIC', 'PRIVATE']).toContain(privacyLevel);
    }
  });

  it('costs 1 point of the rate limit, as recorded', async () => {
    const { variables } = loadFixture('badge-counts');

    const data = await clientAnswering('badge-counts').query<BadgeCountsData>(
      BADGE_COUNTS_QUERY,
      variables,
    );

    expect(data.rateLimit?.cost).toBe(1);
  });

  it('reports an unknown user as not found', async () => {
    const { variables } = loadFixture('badge-counts-unknown-user');

    const error = await clientAnswering('badge-counts-unknown-user')
      .query(BADGE_COUNTS_QUERY, variables)
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(GitHubError);
    expect(error).toHaveProperty('kind', 'not_found');
    expect(error).toHaveProperty('path', ['user']);
  });
});
