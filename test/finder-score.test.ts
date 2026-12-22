import { describe, expect, it } from 'vitest';
import { samplePullRequests, type OutsidePullRequest } from '../src/finder/sample.js';
import { SCORE_RULES, scoreRepository } from '../src/finder/score.js';
import { createGitHubClient } from '../src/github/client.js';
import { fakeFetch } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

const HOUR = 60 * 60 * 1000;
const OPENED = Date.parse('2026-11-01T00:00:00Z');

/** An outside pull request that got its first reply after this many hours, or never. */
function pr(
  replyHours: number | null,
  end: 'open' | 'merged' | 'closed' = 'open',
): OutsidePullRequest {
  return {
    openedAt: OPENED,
    firstReplyAt: replyHours === null ? null : OPENED + replyHours * HOUR,
    finished: end !== 'open',
    merged: end === 'merged',
  };
}

/** The same pull request this many times. */
function times(count: number, pullRequest: OutsidePullRequest): OutsidePullRequest[] {
  return Array.from({ length: count }, () => pullRequest);
}

describe('scoreRepository', () => {
  it('works out the reply rate, the median first reply and the merge rate', () => {
    const score = scoreRepository([
      pr(2, 'merged'),
      pr(10, 'merged'),
      pr(30, 'closed'),
      pr(50),
      pr(null, 'closed'),
      pr(null),
    ]);

    expect(score).toEqual({
      grade: 'good',
      sample: 6,
      replyRate: 0.67,
      medianReplyHours: 20,
      mergeRate: 0.5,
    });
  });

  it('takes the middle value as the median when the count is odd', () => {
    expect(scoreRepository([pr(1), pr(5), pr(100)]).medianReplyHours).toBe(5);
  });

  it(`grades fewer than ${SCORE_RULES.minSample} outside pull requests as unknown`, () => {
    expect(scoreRepository(times(4, pr(1, 'merged'))).grade).toBe('unknown');
    expect(scoreRepository([])).toEqual({
      grade: 'unknown',
      sample: 0,
      replyRate: null,
      medianReplyHours: null,
      mergeRate: null,
    });
  });

  it('grades a quick reply and at least half merged as good', () => {
    const score = scoreRepository([...times(3, pr(72, 'merged')), ...times(3, pr(1, 'closed'))]);

    expect(score.grade).toBe('good');
  });

  it('grades a slow reply, or fewer than half merged, as slow', () => {
    expect(scoreRepository(times(5, pr(73, 'merged'))).grade).toBe('slow');
    expect(
      scoreRepository([...times(2, pr(1, 'merged')), ...times(3, pr(1, 'closed'))]).grade,
    ).toBe('slow');
    expect(scoreRepository(times(5, pr(1))).grade).toBe('slow');
  });

  it(`grades replies to under ${SCORE_RULES.minReplyRate * 100}% as unlikely`, () => {
    const pullRequests = [...times(2, pr(1, 'merged')), ...times(5, pr(null))];

    expect(scoreRepository(pullRequests)).toMatchObject({ grade: 'unlikely', replyRate: 0.29 });
  });

  it(`grades under ${SCORE_RULES.minMergeRate * 100}% merged as unlikely, once enough finished`, () => {
    const rarely = [pr(1, 'merged'), ...times(4, pr(1, 'closed'))];
    const fewFinished = [...times(4, pr(1, 'closed')), ...times(3, pr(1))];

    expect(scoreRepository([...rarely, ...times(1, pr(1, 'closed'))]).grade).toBe('unlikely');
    expect(scoreRepository(rarely).grade).toBe('slow');
    expect(scoreRepository(fewFinished).grade).toBe('slow');
  });

  it('grades real recorded repositories', async () => {
    const recorded = loadFixture('score');
    const github = fakeFetch(fixtureResponse('score'));
    const client = createGitHubClient({ token: 'test-token', fetch: github.fetch });
    const repositories = ['sindresorhus/ky', 'pallets/flask'];
    const recordedNow = Date.parse(`${recorded.recordedAt}T12:00:00Z`);

    const samples = await samplePullRequests(client, repositories, recordedNow);

    // On 2026-12-22, ky replied to every outside pull request and merged most of them, while
    // flask replied within the hour but merged none.
    expect(scoreRepository(samples.get('sindresorhus/ky') ?? []).grade).toBe('good');
    expect(scoreRepository(samples.get('pallets/flask') ?? []).grade).toBe('unlikely');
  });
});
