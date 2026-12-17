import { describe, expect, it } from 'vitest';
import {
  badgeProgress,
  fetchBadgeCounts,
  namesCoAuthor,
  onceBadgeStatus,
  type BadgeCounts,
} from '../src/badges/compute.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import type {
  BadgeCountsData,
  CommitMessages,
  MergeAndReviewRequests,
  OpenedAndClosed,
} from '../src/github/queries.js';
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

/** What octocat did, for a response made up in a test. */
interface Activity {
  mergedPullRequests?: CommitMessages[];
  closedIssues?: OpenedAndClosed[];
  closedPullRequests?: OpenedAndClosed[];
  mergedWithoutReview?: MergeAndReviewRequests[];
  /** The privacy level of each sponsorship. */
  sponsorships?: string[];
}

/** The counts for octocat, from a response with this activity and nothing else. */
async function countsFor(activity: Activity): Promise<BadgeCounts> {
  const data: BadgeCountsData = {
    user: {
      login: 'octocat',
      topRepository: { nodes: [] },
      acceptedAnswers: { totalCount: 3 },
      sponsorships: {
        nodes: (activity.sponsorships ?? []).map((privacyLevel) => ({ privacyLevel })),
      },
    },
    mergedPullRequests: { issueCount: 20, nodes: activity.mergedPullRequests ?? [] },
    closedIssues: { nodes: activity.closedIssues ?? [] },
    closedPullRequests: { nodes: activity.closedPullRequests ?? [] },
    mergedWithoutReview: { nodes: activity.mergedWithoutReview ?? [] },
    rateLimit: { cost: 1 },
  };
  const { client } = setUp(jsonResponse({ data }));
  return fetchBadgeCounts(client, 'octocat');
}

/** A merged pull request whose commits have these message bodies. */
function pullRequest(...messageBodies: string[]): CommitMessages {
  return { commits: { nodes: messageBodies.map((messageBody) => ({ commit: { messageBody } })) } };
}

/** An issue or pull request that was opened at noon and closed this many seconds later. */
function closedAfter(seconds: number): OpenedAndClosed {
  const opened = Date.parse('2026-12-13T12:00:00Z');
  return {
    createdAt: new Date(opened).toISOString(),
    closedAt: new Date(opened + seconds * 1000).toISOString(),
  };
}

/** A pull request without a review, merged by this login after asking these reviewers. */
function mergedBy(login: string, ...reviewerTypes: string[]): MergeAndReviewRequests {
  return {
    mergedBy: { login },
    reviewRequests: {
      nodes: reviewerTypes.map((__typename) => ({ requestedReviewer: { __typename } })),
    },
  };
}

const CO_AUTHOR = 'Co-authored-by: Mona Lisa <mona@example.com>';

describe('fetchBadgeCounts', () => {
  it('turns a real recorded response into counts', async () => {
    const { github, client } = setUp(fixtureResponse('badge-counts'));

    const counts = await fetchBadgeCounts(client, recordedLogin);

    const { user, mergedPullRequests, closedIssues, closedPullRequests } = recordedData;
    const top = user?.topRepository.nodes[0];
    const coAuthored = mergedPullRequests.nodes.filter((pr) =>
      pr.commits?.nodes.some(({ commit }) => /co-authored-by:/i.test(commit.messageBody)),
    );
    const minutesOpen = [...closedIssues.nodes, ...closedPullRequests.nodes].map(
      ({ createdAt, closedAt }) =>
        (Date.parse(closedAt ?? '') - Date.parse(createdAt ?? '')) / 60000,
    );
    const yolo = recordedData.mergedWithoutReview.nodes.filter(({ mergedBy, reviewRequests }) => {
      const types = reviewRequests?.nodes.map(
        ({ requestedReviewer }) => requestedReviewer?.__typename,
      );
      return (
        mergedBy?.login === user?.login && types?.some((type) => type === 'User' || type === 'Team')
      );
    });
    expect(counts).toEqual({
      login: user?.login,
      mergedPullRequests: mergedPullRequests.issueCount,
      topRepositoryStars: top?.stargazerCount ?? 0,
      topRepository: top?.nameWithOwner ?? null,
      acceptedAnswers: user?.acceptedAnswers.totalCount,
      coAuthoredPullRequests: coAuthored.length,
      likelyEarned: {
        quickdraw: minutesOpen.some((minutes) => minutes <= 5),
        yolo: yolo.length > 0,
        'public-sponsor': user?.sponsorships.nodes.some((s) => s.privacyLevel === 'PUBLIC'),
      },
    });
    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
  });

  it('counts nothing for a user without public activity', async () => {
    const counts = await countsFor({});

    expect(counts).toEqual({
      login: 'octocat',
      mergedPullRequests: 20,
      topRepositoryStars: 0,
      topRepository: null,
      acceptedAnswers: 3,
      coAuthoredPullRequests: 0,
      likelyEarned: { quickdraw: false, yolo: false, 'public-sponsor': false },
    });
  });

  it('counts each merged pull request with a co-authored commit once', async () => {
    const counts = await countsFor({
      mergedPullRequests: [
        pullRequest('Add a test', `Fix the build\n\n${CO_AUTHOR}`, CO_AUTHOR),
        pullRequest('No co-author here'),
        pullRequest('Pair on the parser', `Tidy up\n\n${CO_AUTHOR}`),
        pullRequest('Co-authored-by: someone without an email'),
        {},
      ],
    });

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

describe('signs of the one-time badges', () => {
  it('finds Quickdraw in an issue or a pull request closed within 5 minutes', async () => {
    const issue = await countsFor({ closedIssues: [closedAfter(3600), closedAfter(300)] });
    const pull = await countsFor({ closedPullRequests: [closedAfter(42)] });

    expect(issue.likelyEarned.quickdraw).toBe(true);
    expect(pull.likelyEarned.quickdraw).toBe(true);
  });

  it('does not find Quickdraw in anything closed later, or not closed', async () => {
    const counts = await countsFor({
      closedIssues: [closedAfter(301), { createdAt: '2026-12-13T12:00:00Z', closedAt: null }, {}],
      closedPullRequests: [closedAfter(-60)],
    });

    expect(counts.likelyEarned.quickdraw).toBe(false);
  });

  it('finds YOLO when the user merged before a person or a team they asked reviewed it', async () => {
    const person = await countsFor({ mergedWithoutReview: [mergedBy('octocat', 'User')] });
    const team = await countsFor({ mergedWithoutReview: [mergedBy('OctoCat', 'Bot', 'Team')] });

    expect(person.likelyEarned.yolo).toBe(true);
    expect(team.likelyEarned.yolo).toBe(true);
  });

  it('does not find YOLO without a review asked from a person, or when someone else merged', async () => {
    const counts = await countsFor({
      mergedWithoutReview: [
        mergedBy('octocat'),
        mergedBy('octocat', 'Bot'),
        mergedBy('hubot', 'User'),
        {
          mergedBy: { login: 'octocat' },
          reviewRequests: { nodes: [{ requestedReviewer: null }] },
        },
        { mergedBy: { login: 'octocat' } },
        { mergedBy: null },
        {},
      ],
    });

    expect(counts.likelyEarned.yolo).toBe(false);
  });

  it('finds Public Sponsor only in a public sponsorship', async () => {
    const both = await countsFor({ sponsorships: ['PRIVATE', 'PUBLIC'] });
    const privateOnly = await countsFor({ sponsorships: ['PRIVATE'] });

    expect(both.likelyEarned['public-sponsor']).toBe(true);
    expect(privateOnly.likelyEarned['public-sponsor']).toBe(false);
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

/** Counts with one tiered badge at Bronze and Quickdraw and Public Sponsor likely earned. */
const counts: BadgeCounts = {
  login: 'octocat',
  mergedPullRequests: 20,
  topRepositoryStars: 3,
  topRepository: 'octocat/hello-world',
  acceptedAnswers: 0,
  coAuthoredPullRequests: 12,
  likelyEarned: { quickdraw: true, yolo: false, 'public-sponsor': true },
};

describe('badgeProgress', () => {
  it('gives the progress toward each badge, in the order the card shows them', () => {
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

describe('onceBadgeStatus', () => {
  it('says which one-time badges were likely earned, in the order the card shows them', () => {
    const rows = onceBadgeStatus(counts).map(({ badge, likelyEarned }) => [
      badge.name,
      likelyEarned,
    ]);

    expect(rows).toEqual([
      ['Quickdraw', true],
      ['YOLO', false],
      ['Public Sponsor', true],
    ]);
  });
});
