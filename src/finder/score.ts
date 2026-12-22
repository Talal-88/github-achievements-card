import type { OutsidePullRequest } from './sample.js';

/**
 * How a repository answers pull requests from people outside the project:
 *
 * - `good`: replies quickly and merges at least half.
 * - `slow`: replies and merges, but slowly or less often.
 * - `unlikely`: rarely replies or rarely merges, so a pull request will likely go nowhere.
 * - `unknown`: too few outside pull requests to tell.
 */
export type Grade = 'good' | 'slow' | 'unlikely' | 'unknown';

/** The thresholds behind the grades. docs/scoring.md explains them. */
export const SCORE_RULES = {
  /** Fewer outside pull requests than this give the grade `unknown`. */
  minSample: 5,
  /** `good` needs a median first reply within this many hours. */
  goodReplyHours: 72,
  /** `good` needs at least this share of finished pull requests merged. */
  goodMergeRate: 0.5,
  /** Replying to fewer than this share of pull requests gives `unlikely`. */
  minReplyRate: 0.3,
  /** Merging fewer than this share of finished pull requests gives `unlikely`... */
  minMergeRate: 0.2,
  /** ...once at least this many have finished. */
  minFinished: 5,
} as const;

/** A repository's grade and the numbers behind it. */
export interface RepositoryScore {
  grade: Grade;
  /** How many outside pull requests the numbers come from. */
  sample: number;
  /** The share of them that got a reply, from 0 to 1, or null without any. */
  replyRate: number | null;
  /** The median time to the first reply, in hours, or null when none got one. */
  medianReplyHours: number | null;
  /** The share of the finished ones that were merged, from 0 to 1, or null when none finished. */
  mergeRate: number | null;
}

const HOUR_MS = 60 * 60 * 1000;

/** The grade and the numbers for a repository's outside pull requests. */
export function scoreRepository(pullRequests: readonly OutsidePullRequest[]): RepositoryScore {
  const replyHours = pullRequests.flatMap(({ openedAt, firstReplyAt }) => {
    return firstReplyAt === null ? [] : [(firstReplyAt - openedAt) / HOUR_MS];
  });
  const finished = pullRequests.filter((pullRequest) => pullRequest.finished);
  const merged = finished.filter((pullRequest) => pullRequest.merged);
  const score = {
    sample: pullRequests.length,
    replyRate: share(replyHours.length, pullRequests.length),
    medianReplyHours: replyHours.length > 0 ? round(median(replyHours), 1) : null,
    mergeRate: share(merged.length, finished.length),
  };
  return { grade: gradeFor(score, finished.length), ...score };
}

function gradeFor(score: Omit<RepositoryScore, 'grade'>, finished: number): Grade {
  const { sample, replyRate, medianReplyHours, mergeRate } = score;
  if (sample < SCORE_RULES.minSample) {
    return 'unknown';
  }
  const rarelyReplies = (replyRate ?? 0) < SCORE_RULES.minReplyRate;
  const rarelyMerges =
    finished >= SCORE_RULES.minFinished && (mergeRate ?? 0) < SCORE_RULES.minMergeRate;
  if (rarelyReplies || rarelyMerges) {
    return 'unlikely';
  }
  const quick = medianReplyHours !== null && medianReplyHours <= SCORE_RULES.goodReplyHours;
  return quick && (mergeRate ?? 0) >= SCORE_RULES.goodMergeRate ? 'good' : 'slow';
}

function share(part: number, whole: number): number | null {
  return whole === 0 ? null : round(part / whole, 2);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
