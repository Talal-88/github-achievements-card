import { assertValidLogin } from '../lib/validate.js';

/*
 * The GraphQL queries the app sends to GitHub, and the shape of the data they return.
 *
 * Every query uses only public data, even when the token could read more: repositories are
 * filtered with `privacy: PUBLIC`, searches include `is:public`, and only sponsorships whose
 * privacy level is PUBLIC count. Each query also asks for `rateLimit { cost }`, so
 * scripts/record-fixtures.ts can report what it costs.
 */

/**
 * How many of the user's latest merged pull requests the Pair Extraordinaire estimate reads. With
 * this many, the whole query still costs 1 point.
 */
export const CO_AUTHOR_SAMPLE = 50;

/**
 * How many of the user's latest closed issues, and of their latest pull requests closed without a
 * merge, Quickdraw reads.
 */
export const QUICKDRAW_SAMPLE = 100;

/** How many of the user's latest merged pull requests without a review YOLO reads. */
export const YOLO_SAMPLE = 50;

/**
 * Everything the card shows, in one request: the counts behind the tiered badges, and signs of
 * the one-time badges. Each search brings the user's latest results first.
 */
export const BADGE_COUNTS_QUERY = `
  query BadgeCounts(
    $login: String!
    $mergedPullRequests: String!
    $closedIssues: String!
    $closedPullRequests: String!
    $mergedWithoutReview: String!
  ) {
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
      sponsorships: sponsorshipsAsSponsor(first: 100, activeOnly: false) {
        nodes {
          privacyLevel
        }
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
    closedIssues: search(type: ISSUE, query: $closedIssues, first: ${QUICKDRAW_SAMPLE}) {
      nodes {
        ... on Issue {
          createdAt
          closedAt
        }
      }
    }
    closedPullRequests: search(type: ISSUE, query: $closedPullRequests, first: ${QUICKDRAW_SAMPLE}) {
      nodes {
        ... on PullRequest {
          createdAt
          closedAt
        }
      }
    }
    mergedWithoutReview: search(type: ISSUE, query: $mergedWithoutReview, first: ${YOLO_SAMPLE}) {
      nodes {
        ... on PullRequest {
          mergedBy {
            login
          }
          reviewRequests: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT], first: 10) {
            nodes {
              ... on ReviewRequestedEvent {
                requestedReviewer {
                  __typename
                }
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

// The search result types below have optional fields because a result of another type comes back
// as an empty object.

/** A merged pull request with the message bodies of its first 100 commits. */
export interface CommitMessages {
  commits?: { nodes: { commit: { messageBody: string } }[] };
}

/** An issue or pull request with when it was opened and when it was closed. */
export interface OpenedAndClosed {
  createdAt?: string;
  closedAt?: string | null;
}

/** A merged pull request with who merged it and whom a review was asked from. */
export interface MergeAndReviewRequests {
  mergedBy?: { login: string } | null;
  reviewRequests?: { nodes: { requestedReviewer?: { __typename: string } | null }[] };
}

export interface BadgeCountsData {
  user: {
    login: string;
    topRepository: { nodes: { nameWithOwner: string; stargazerCount: number }[] };
    acceptedAnswers: { totalCount: number };
    sponsorships: { nodes: { privacyLevel: string }[] };
  } | null;
  mergedPullRequests: { issueCount: number; nodes: CommitMessages[] };
  closedIssues: { nodes: OpenedAndClosed[] };
  closedPullRequests: { nodes: OpenedAndClosed[] };
  mergedWithoutReview: { nodes: MergeAndReviewRequests[] };
  rateLimit: { cost: number } | null;
}

// A type alias rather than an interface, so it fits the client's Record<string, unknown>.
export type BadgeCountsVariables = {
  login: string;
  mergedPullRequests: string;
  closedIssues: string;
  closedPullRequests: string;
  mergedWithoutReview: string;
};

/**
 * The variables for BADGE_COUNTS_QUERY. The login goes into search queries, so anything that is
 * not a GitHub username is refused with a TypeError.
 *
 * Every search says is:issue or is:pr. With a fine-grained token, a search that says neither finds
 * nothing, so closed issues and closed pull requests are searched apart.
 */
export function badgeCountsVariables(login: string): BadgeCountsVariables {
  assertValidLogin(login);
  const latestOfUser = `is:public author:${login} sort:created-desc`;
  return {
    login,
    mergedPullRequests: `is:pr is:merged ${latestOfUser}`,
    closedIssues: `is:issue is:closed ${latestOfUser}`,
    closedPullRequests: `is:pr is:closed is:unmerged ${latestOfUser}`,
    mergedWithoutReview: `is:pr is:merged review:none ${latestOfUser}`,
  };
}

/** How many of the user's repositories the language count reads, most recently pushed first. */
export const LANGUAGE_REPOSITORY_SAMPLE = 100;

/**
 * The languages of the user's own public repositories that are not forks, with how many bytes of
 * each a repository has. It costs 1 point.
 */
export const LANGUAGES_QUERY = `
  query Languages($login: String!) {
    user(login: $login) {
      login
      repositories(
        first: ${LANGUAGE_REPOSITORY_SAMPLE}
        ownerAffiliations: [OWNER]
        isFork: false
        privacy: PUBLIC
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        nodes {
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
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

/** A repository's languages, with how many bytes of each it has. */
export interface RepositoryLanguages {
  languages: { edges: { size: number; node: { name: string } }[] };
}

export interface LanguagesData {
  user: { login: string; repositories: { nodes: RepositoryLanguages[] } } | null;
  rateLimit: { cost: number } | null;
}

export type LanguagesVariables = { login: string };

/** The variables for LANGUAGES_QUERY. Anything that is not a GitHub username is refused. */
export function languagesVariables(login: string): LanguagesVariables {
  assertValidLogin(login);
  return { login };
}
