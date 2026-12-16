import { describe, expect, it } from 'vitest';
import { createGitHubClient, type GitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  CO_AUTHOR_SAMPLE,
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
    expect(badgeCountsVariables('octocat')).toEqual({
      login: 'octocat',
      mergedPullRequests: 'is:pr is:merged is:public author:octocat sort:created-desc',
    });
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
