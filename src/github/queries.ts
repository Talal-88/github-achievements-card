import { assertValidLogin } from '../lib/validate.js';

/*
 * The GraphQL queries the app sends to GitHub, and the shape of the data they return.
 *
 * Every query asks only for public data, even when the token could read more: repositories are
 * filtered with `privacy: PUBLIC` and searches include `is:public`. Each query also asks for
 * `rateLimit { cost }`, so scripts/record-fixtures.ts can report what it costs.
 */

/**
 * How many of the user's latest merged pull requests the Pair Extraordinaire estimate reads. With
 * this many, the whole query still costs 1 point.
 */
export const CO_AUTHOR_SAMPLE = 50;

/**
 * The counts behind Pull Shark, Starstruck, Galaxy Brain and Pair Extraordinaire, in one request.
 * The merged pull request search also brings the commit messages of the latest ones, newest first.
 */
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
    mergedPullRequests: search(type: ISSUE, query: $mergedPullRequests, first: ${CO_AUTHOR_SAMPLE}) {
      issueCount
      nodes {
        ... on PullRequest {
          commits(first: 100) {
            nodes {
              commit {
                messageBody
              }
            }
          }
        }
      }
    }
    rateLimit {
      cost
    }
  }
`;

/** A merged pull request with the message bodies of its first 100 commits. */
export interface CommitMessages {
  // Optional because a search result that is not a pull request comes back as an empty object.
  commits?: { nodes: { commit: { messageBody: string } }[] };
}

export interface BadgeCountsData {
  user: {
    login: string;
    topRepository: { nodes: { nameWithOwner: string; stargazerCount: number }[] };
    acceptedAnswers: { totalCount: number };
  } | null;
  mergedPullRequests: { issueCount: number; nodes: CommitMessages[] };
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
  return {
    login,
    mergedPullRequests: `is:pr is:merged is:public author:${login} sort:created-desc`,
  };
}
