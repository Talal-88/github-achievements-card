import { describe, expect, it } from 'vitest';
import { badgeProgress, fetchBadgeCounts, type BadgeCounts } from '../src/badges/compute.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import type { BadgeCountsData } from '../src/github/queries.js';
import { fakeFetch, jsonResponse, type FakeFetch } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

const recorded = loadFixture('badge-counts');
/** What GitHub sent in the recorded response. */
const recordedData = (recorded.body as { data: BadgeCountsData }).data;
const recordedLogin = String(recorded.variables.login);

function setUp(...responses: Response[]): {
  github: FakeFetch;
  client: ReturnType<typeof createGitHubClient>;
} {
  const github = fakeFetch(...responses);
  return { github, client: createGitHubClient({ token: 'test-token', fetch: github.fetch }) };
}

describe('fetchBadgeCounts', () => {
  it('turns a real recorded response into counts', async () => {
    const { github, client } = setUp(fixtureResponse('badge-counts'));

    const counts = await fetchBadgeCounts(client, recordedLogin);

    const { user, mergedPullRequests } = recordedData;
    const top = user?.topRepository.nodes[0];
    expect(counts).toEqual({
      login: user?.login,
      mergedPullRequests: mergedPullRequests.issueCount,
      topRepositoryStars: top?.stargazerCount ?? 0,
      topRepository: top?.nameWithOwner ?? null,
      acceptedAnswers: user?.acceptedAnswers.totalCount,
    });
    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
  });

  it('counts no stars for a user without public repositories', async () => {
    const data: BadgeCountsData = {
      user: { login: 'octocat', topRepository: { nodes: [] }, acceptedAnswers: { totalCount: 3 } },
      mergedPullRequests: { issueCount: 20 },
      rateLimit: { cost: 1 },
    };
    const { client } = setUp(jsonResponse({ data }));

    const counts = await fetchBadgeCounts(client, 'octocat');

    expect(counts).toEqual({
      login: 'octocat',
      mergedPullRequests: 20,
      topRepositoryStars: 0,
      topRepository: null,
      acceptedAnswers: 3,
    });
  });

  it('reports an unknown user as not found', async () => {
    const { client } = setUp(fixtureResponse('badge-counts-unknown-user'));

    const error = await fetchBadgeCounts(client, 'no-such-user-for-fixtures').catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(GitHubError);
    expect(error).toHaveProperty('kind', 'not_found');
  });

  it('reports a user that comes back empty as not found', async () => {
    const data = { user: null, mergedPullRequests: { issueCount: 0 }, rateLimit: null };
    const { client } = setUp(jsonResponse({ data }));

    const error = await fetchBadgeCounts(client, 'octocat').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(GitHubError);
    expect(error).toHaveProperty('kind', 'not_found');
  });

  it('refuses an invalid login before calling GitHub', async () => {
    const { github, client } = setUp();

    await expect(fetchBadgeCounts(client, 'octocat is:private')).rejects.toThrow(TypeError);
    expect(github.calls).toHaveLength(0);
  });
});

describe('badgeProgress', () => {
  it('gives the progress toward each badge, in the order the card shows them', () => {
    const counts: BadgeCounts = {
      login: 'octocat',
      mergedPullRequests: 20,
      topRepositoryStars: 3,
      topRepository: 'octocat/hello-world',
      acceptedAnswers: 0,
    };

    const rows = badgeProgress(counts).map(({ badge, progress }) => [
      badge.name,
      progress.tier,
      progress.next?.tier,
      progress.next?.remaining,
    ]);

    expect(rows).toEqual([
      ['Pull Shark', 'Bronze', 'Silver', 108],
      ['Starstruck', null, 'Default', 13],
      ['Galaxy Brain', null, 'Default', 2],
    ]);
  });
});
