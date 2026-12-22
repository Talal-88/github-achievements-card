import type { GitHubClient } from '../github/client.js';
import {
  REPOSITORIES_PER_SCORE_QUERY,
  scoreQuery,
  scoreVariables,
  type PullRequestNode,
  type ReplyNode,
  type ScoreData,
} from '../github/queries.js';

/** How GitHub marks someone outside the project: they have no role in the repository. */
const OUTSIDE = new Set(['CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER', 'NONE']);

/** How GitHub marks the project's own people, whose replies count. */
const MAINTAINERS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** A pull request from someone outside the project, and how the project answered it. */
export interface OutsidePullRequest {
  /** When it was opened, in milliseconds since 1970. */
  openedAt: number;
  /** When a maintainer first replied, merged it or reviewed it, or null if none did. */
  firstReplyAt: number | null;
  /** Whether it is closed or merged. */
  finished: boolean;
  merged: boolean;
}

/**
 * Reads each repository's latest pull requests that are old enough to judge, and keeps the ones
 * people outside the project opened. Bots are left out on both sides. Asks for at most
 * REPOSITORIES_PER_SCORE_QUERY repositories in each request, and sends the requests together.
 */
export async function samplePullRequests(
  client: GitHubClient,
  repositories: readonly string[],
  now: number,
): Promise<Map<string, OutsidePullRequest[]>> {
  const batches: string[][] = [];
  for (let start = 0; start < repositories.length; start += REPOSITORIES_PER_SCORE_QUERY) {
    batches.push(repositories.slice(start, start + REPOSITORIES_PER_SCORE_QUERY));
  }
  const answers = await Promise.all(
    batches.map((batch) => {
      return client.query<ScoreData>(scoreQuery(batch.length), scoreVariables(batch, now));
    }),
  );
  const samples = new Map<string, OutsidePullRequest[]>();
  batches.forEach((batch, batchIndex) => {
    batch.forEach((repository, index) => {
      const nodes = answers[batchIndex]?.[`repo${index}`]?.nodes ?? [];
      samples.set(repository, nodes.filter(isOutsidePullRequest).map(toOutsidePullRequest));
    });
  });
  return samples;
}

function isOutsidePullRequest(node: Partial<PullRequestNode>): node is PullRequestNode {
  return (
    node.authorAssociation !== undefined &&
    OUTSIDE.has(node.authorAssociation) &&
    node.author?.__typename !== 'Bot'
  );
}

function toOutsidePullRequest(pullRequest: PullRequestNode): OutsidePullRequest {
  const replies = [...pullRequest.comments.nodes, ...pullRequest.reviews.nodes]
    .filter(isMaintainerReply)
    .map(({ createdAt }) => Date.parse(createdAt));
  if (pullRequest.mergedAt !== null) {
    replies.push(Date.parse(pullRequest.mergedAt));
  }
  return {
    openedAt: Date.parse(pullRequest.createdAt),
    firstReplyAt: replies.length > 0 ? Math.min(...replies) : null,
    finished: pullRequest.state !== 'OPEN',
    merged: pullRequest.state === 'MERGED',
  };
}

function isMaintainerReply(reply: ReplyNode): boolean {
  return MAINTAINERS.has(reply.authorAssociation) && reply.author?.__typename !== 'Bot';
}
