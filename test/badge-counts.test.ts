import { describe, expect, it } from 'vitest';
import {
  badgeProgress,
  fetchBadgeCounts,
  namesCoAuthor,
  type BadgeCounts,
} from '../src/badges/compute.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import type { BadgeCountsData, CommitMessages } from '../src/github/queries.js';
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

/** A merged pull request whose commits have these message bodies. */
function pullRequest(...messageBodies: string[]): CommitMessages {
  return { commits: { nodes: messageBodies.map((messageBody) => ({ commit: { messageBody } })) } };
}

/** A response for octocat with these merged pull requests and nothing else. */
function responseWith(pullRequests: CommitMessages[]): Response {
  const data: BadgeCountsData = {
    user: { login: 'octocat', topRepository: { nodes: [] }, acceptedAnswers: { totalCount: 3 } },
    mergedPullRequests: { issueCount: 20, nodes: pullRequests },
    rateLimit: { cost: 1 },
  };
  return jsonResponse({ data });
}

const CO_AUTHOR = 'Co-authored-by: Mona Lisa <mona@example.com>';

describe('fetchBadgeCounts', () => {
  it('turns a real recorded response into counts', async () => {
    const { github, client } = setUp(fixtureResponse('badge-counts'));

    const counts = await fetchBadgeCounts(client, recordedLogin);

    const { user, mergedPullRequests } = recordedData;
    const top = user?.topRepository.nodes[0];
    const coAuthored = mergedPullRequests.nodes.filter((pr) =>
      pr.commits?.nodes.some(({ commit }) => /co-authored-by:/i.test(commit.messageBody)),
    );
    expect(counts).toEqual({
      login: user?.login,
      mergedPullRequests: mergedPullRequests.issueCount,
      topRepositoryStars: top?.stargazerCount ?? 0,
      topRepository: top?.nameWithOwner ?? null,
      acceptedAnswers: user?.acceptedAnswers.totalCount,
      coAuthoredPullRequests: coAuthored.length,
    });
    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
  });

  it('counts no stars for a user without public repositories', async () => {
    const { client } = setUp(responseWith([]));

    const counts = await fetchBadgeCounts(client, 'octocat');

    expect(counts).toEqual({
      login: 'octocat',
      mergedPullRequests: 20,
      topRepositoryStars: 0,
      topRepository: null,
      acceptedAnswers: 3,
      coAuthoredPullRequests: 0,
    });
  });

  it('counts each merged pull request with a co-authored commit once', async () => {
    const { client } = setUp(
      responseWith([
        pullRequest('Add a test', `Fix the build\n\n${CO_AUTHOR}`, CO_AUTHOR),
        pullRequest('No co-author here'),
        pullRequest('Pair on the parser', `Tidy up\n\n${CO_AUTHOR}`),
        pullRequest('Co-authored-by: someone without an email'),
        {},
      ]),
    );

    const counts = await fetchBadgeCounts(client, 'octocat');

    expect(counts.coAuthoredPullRequests).toBe(2);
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
    const data = { user: null, mergedPullRequests: { issueCount: 0, nodes: [] }, rateLimit: null };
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

describe('namesCoAuthor', () => {
  it.each([
    ['a trailer after the message', `Fix it\n\n${CO_AUTHOR}`],
    ['a trailer in lower case', 'co-authored-by: Mona Lisa <mona@example.com>'],
    [
      'a trailer with Windows line endings',
      `${CO_AUTHOR}\r\nCo-authored-by: Hubot <hu@bot.dev>\r\n`,
    ],
    ['a trailer next to a sign-off', `Signed-off-by: Ana <ana@example.com>\n${CO_AUTHOR}`],
  ])('finds %s', (_, message) => {
    expect(namesCoAuthor(message)).toBe(true);
  });

  it.each([
    ['an empty message', ''],
    ['a trailer without an email', 'Co-authored-by: Mona Lisa'],
    ['a trailer inside a sentence', `See the ${CO_AUTHOR} line below`],
    ['text after the email', `${CO_AUTHOR} and friends`],
    ['a sign-off only', 'Signed-off-by: Ana <ana@example.com>'],
  ])('ignores %s', (_, message) => {
    expect(namesCoAuthor(message)).toBe(false);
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
      coAuthoredPullRequests: 12,
    };

    const rows = badgeProgress(counts).map(({ badge, progress, estimate }) => [
      badge.name,
      progress.tier,
      progress.next?.tier,
      progress.next?.remaining,
      estimate,
    ]);

    expect(rows).toEqual([
      ['Pull Shark', 'Bronze', 'Silver', 108, false],
      ['Starstruck', null, 'Default', 13, false],
      ['Galaxy Brain', null, 'Default', 2, false],
      ['Pair Extraordinaire', 'Bronze', 'Silver', 12, true],
    ]);
  });
});
