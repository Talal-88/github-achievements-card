import { describe, expect, it } from 'vitest';
import { samplePullRequests } from '../src/finder/sample.js';
import { createGitHubClient } from '../src/github/client.js';
import {
  REPOSITORIES_PER_SCORE_QUERY,
  scoreQuery,
  scoreVariables,
  type PullRequestNode,
  type ReplyNode,
} from '../src/github/queries.js';
import { fakeFetch, jsonResponse } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';
import { daysAgo, NOW } from './helpers/issues.js';

function clientAnswering(...responses: Response[]) {
  const github = fakeFetch(...responses);
  return { github, client: createGitHubClient({ token: 'test-token', fetch: github.fetch }) };
}

/** A reply from someone with this role, this many days before NOW. */
function reply(authorAssociation: string, days: number, type = 'User'): ReplyNode {
  return { authorAssociation, createdAt: daysAgo(days), author: { __typename: type } };
}

/** A pull request opened 20 days before NOW, with whatever the test changes. */
function pullRequest(changes: Partial<PullRequestNode> = {}): PullRequestNode {
  return {
    authorAssociation: 'NONE',
    author: { __typename: 'User' },
    createdAt: daysAgo(20),
    state: 'OPEN',
    mergedAt: null,
    comments: { nodes: [] },
    reviews: { nodes: [] },
    ...changes,
  };
}

describe('the score query', () => {
  it('searches pull requests opened at least a week ago in each repository', () => {
    expect(scoreVariables(['sindresorhus/ky', 'pallets/flask'], NOW)).toEqual({
      repo0: 'repo:sindresorhus/ky is:pr created:<2026-12-10 sort:created-desc',
      repo1: 'repo:pallets/flask is:pr created:<2026-12-10 sort:created-desc',
    });
  });

  it('has one search for each repository', () => {
    const query = scoreQuery(2);

    expect(query).toContain('query Score($repo0: String!, $repo1: String!)');
    expect(query).not.toContain('repo2');
  });

  it.each(['ky', 'a/b c', 'a/b is:open', 'a b/c', '/name', 'owner/'])(
    'refuses "%s", which is not a repository as owner/name',
    (repository) => {
      expect(() => scoreVariables([repository], NOW)).toThrow(TypeError);
    },
  );
});

describe('samplePullRequests', () => {
  it('reads a real recorded response', async () => {
    const recorded = loadFixture('score');
    const { github, client } = clientAnswering(fixtureResponse('score'));
    const recordedNow = Date.parse(`${recorded.recordedAt}T12:00:00Z`);

    const samples = await samplePullRequests(
      client,
      ['sindresorhus/ky', 'pallets/flask'],
      recordedNow,
    );

    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
    expect([...samples.keys()]).toEqual(['sindresorhus/ky', 'pallets/flask']);
    for (const sample of samples.values()) {
      expect(sample.length).toBeGreaterThan(0);
      for (const pr of sample) {
        expect(pr.openedAt).toBeLessThan(recordedNow - 6 * 24 * 60 * 60 * 1000);
        expect(pr.firstReplyAt === null || pr.firstReplyAt >= pr.openedAt).toBe(true);
        if (pr.merged) {
          expect(pr.finished).toBe(true);
          expect(pr.firstReplyAt).not.toBeNull();
        }
      }
    }
  });

  it('keeps pull requests from people outside the project, and not from bots', async () => {
    const data = {
      repo0: {
        nodes: [
          pullRequest({ authorAssociation: 'FIRST_TIME_CONTRIBUTOR' }),
          pullRequest({ authorAssociation: 'MEMBER' }),
          pullRequest({ authorAssociation: 'OWNER' }),
          pullRequest({ authorAssociation: 'NONE', author: { __typename: 'Bot' } }),
          pullRequest({ authorAssociation: 'CONTRIBUTOR', author: null }),
          {},
        ],
      },
      rateLimit: { cost: 1 },
    };
    const { client } = clientAnswering(jsonResponse({ data }));

    const samples = await samplePullRequests(client, ['octo/repo'], NOW);

    expect(samples.get('octo/repo')).toHaveLength(2);
  });

  it('takes the first reply from a maintainer that is not a bot, or the merge', async () => {
    const data = {
      repo0: {
        nodes: [
          pullRequest({
            comments: {
              nodes: [reply('NONE', 19), reply('MEMBER', 18, 'Bot'), reply('MEMBER', 16)],
            },
            reviews: { nodes: [reply('COLLABORATOR', 17)] },
          }),
          pullRequest({ state: 'MERGED', mergedAt: daysAgo(15) }),
          pullRequest({ state: 'CLOSED', comments: { nodes: [reply('CONTRIBUTOR', 19)] } }),
        ],
      },
      rateLimit: { cost: 1 },
    };
    const { client } = clientAnswering(jsonResponse({ data }));

    const samples = await samplePullRequests(client, ['octo/repo'], NOW);

    expect(samples.get('octo/repo')).toEqual([
      {
        openedAt: Date.parse(daysAgo(20)),
        firstReplyAt: Date.parse(daysAgo(17)),
        finished: false,
        merged: false,
      },
      {
        openedAt: Date.parse(daysAgo(20)),
        firstReplyAt: Date.parse(daysAgo(15)),
        finished: true,
        merged: true,
      },
      { openedAt: Date.parse(daysAgo(20)), firstReplyAt: null, finished: true, merged: false },
    ]);
  });

  it(`reads at most ${REPOSITORIES_PER_SCORE_QUERY} repositories in each request`, async () => {
    const repositories = ['a/1', 'a/2', 'a/3', 'a/4', 'a/5', 'b/6', 'b/7'];
    const first = { repo4: { nodes: [pullRequest()] }, rateLimit: { cost: 1 } };
    const second = { repo1: { nodes: [pullRequest(), pullRequest()] }, rateLimit: { cost: 1 } };
    const { github, client } = clientAnswering(
      jsonResponse({ data: first }),
      jsonResponse({ data: second }),
    );

    const samples = await samplePullRequests(client, repositories, NOW);

    expect(github.calls).toHaveLength(2);
    expect(Object.keys((github.calls[1]?.body as { variables: object }).variables)).toEqual([
      'repo0',
      'repo1',
    ]);
    expect(samples.get('a/5')).toHaveLength(1);
    expect(samples.get('b/7')).toHaveLength(2);
    expect(samples.get('a/1')).toEqual([]);
  });

  it('does not call GitHub without repositories', async () => {
    const { github, client } = clientAnswering();

    expect((await samplePullRequests(client, [], NOW)).size).toBe(0);
    expect(github.calls).toHaveLength(0);
  });
});
