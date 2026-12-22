import type { Grade } from '../../src/finder/score.js';
import type { PullRequestNode } from '../../src/github/queries.js';
import { jsonResponse } from './fetch.js';
import { fixtureResponse } from './fixtures.js';

/** Five outside pull requests that give a repository this grade. */
export function sampleFor(grade: Grade): Partial<PullRequestNode>[] {
  const opened = Date.parse('2026-11-01T00:00:00Z');
  const pullRequest = (replyHours: number | null, merged: boolean): PullRequestNode => ({
    authorAssociation: 'NONE',
    author: { __typename: 'User' },
    createdAt: new Date(opened).toISOString(),
    state: merged ? 'MERGED' : 'CLOSED',
    mergedAt:
      merged && replyHours !== null ? new Date(opened + replyHours * 3600000).toISOString() : null,
    comments: { nodes: [] },
    reviews: { nodes: [] },
  });
  const five = (replyHours: number | null, merged: boolean) =>
    Array.from({ length: 5 }, () => pullRequest(replyHours, merged));
  switch (grade) {
    case 'good':
      return five(1, true);
    case 'slow':
      return five(100, true);
    case 'unlikely':
      return five(null, false);
    case 'unknown':
      return [];
  }
}

/** A query the fake GitHub was sent: its operation name and its variables. */
export interface SentQuery {
  name: string;
  variables: Record<string, string>;
}

/**
 * A fetch for a fake GitHub that answers each query the finder sends: the recorded languages and
 * search, and made-up pull requests that give each repository the grade asked for, `good` when
 * none is. `queries` records what was sent.
 */
export function finderFetch(grades: Record<string, Grade> = {}): {
  fetch: typeof fetch;
  queries: SentQuery[];
} {
  const queries: SentQuery[] = [];
  const fetchFn: typeof fetch = (_, init) => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    const { query, variables } = JSON.parse(body) as {
      query: string;
      variables: Record<string, string>;
    };
    const name = /query (\w+)/.exec(query)?.[1] ?? '';
    queries.push({ name, variables });
    if (name === 'Languages') {
      return Promise.resolve(fixtureResponse('languages'));
    }
    if (name === 'IssueSearch') {
      return Promise.resolve(fixtureResponse('issue-search'));
    }
    const data = Object.fromEntries(
      Object.entries(variables).map(([key, value]) => {
        const repository = /^repo:(\S+)/.exec(value)?.[1] ?? '';
        return [key, { nodes: sampleFor(grades[repository] ?? 'good') }];
      }),
    );
    return Promise.resolve(jsonResponse({ data: { ...data, rateLimit: { cost: 1 } } }));
  };
  return { fetch: fetchFn, queries };
}
