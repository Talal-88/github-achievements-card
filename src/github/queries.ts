import { assertValidLogin } from '../lib/validate.js';

/*
 * The GraphQL queries the app sends to GitHub, and the shape of the data they return.
 *
 * Every query asks only for public data, even when the token could read more: repositories are
 * filtered with `privacy: PUBLIC` and searches include `is:public`. Each query also asks for
 * `rateLimit { cost }`, so scripts/record-fixtures.ts can report what it costs.
 */

/** The counts behind Pull Shark, Starstruck and Galaxy Brain, in one request. */
export const BADGE_COUNTS_QUERY = `
  query BadgeCounts($login: String!, $mergedPullRequests: String!) {
    user(login: $login) {
      login
      topRepository: repositories(
        first: 1
        ownerAffiliations: [OWNER]
        isFork: false
        privacy: PUBLIC
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        nodes {
          nameWithOwner
          stargazerCount
        }
      }
      acceptedAnswers: repositoryDiscussionComments(onlyAnswers: true) {
        totalCount
      }
    }
    mergedPullRequests: search(type: ISSUE, query: $mergedPullRequests) {
      issueCount
    }
    rateLimit {
      cost
    }
  }
`;

export interface BadgeCountsData {
  user: {
    login: string;
    topRepository: { nodes: { nameWithOwner: string; stargazerCount: number }[] };
    acceptedAnswers: { totalCount: number };
  } | null;
  mergedPullRequests: { issueCount: number };
  rateLimit: { cost: number } | null;
}

// A type alias rather than an interface, so it fits the client's Record<string, unknown>.
export type BadgeCountsVariables = {
  login: string;
  mergedPullRequests: string;
};

/**
 * The variables for BADGE_COUNTS_QUERY. The login goes into a search query, so anything that is
 * not a GitHub username is refused with a TypeError.
 */
export function badgeCountsVariables(login: string): BadgeCountsVariables {
  assertValidLogin(login);
  return { login, mergedPullRequests: `is:pr is:merged is:public author:${login}` };
}
