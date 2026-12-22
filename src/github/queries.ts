import { assertValidLogin, isValidLanguage, isValidRepository } from '../lib/validate.js';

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

/** How many open issues each language's search reads. */
export const ISSUES_PER_LANGUAGE = 20;

/** How many of an issue's latest comments and mentions the finder reads. */
export const TIMELINE_SAMPLE = 20;

/** The labels the finder looks for. An issue with either one matches. */
export const ISSUE_LABELS = ['good first issue', 'help wanted'] as const;

/**
 * One search for each language, in one request: open issues with either label that nobody is
 * assigned to, with no linked pull request, in repositories that are not archived, the most
 * recently updated first.
 */
export function issueSearchQuery(languageCount: number): string {
  const indexes = Array.from({ length: languageCount }, (_, index) => index);
  const variables = indexes.map((index) => `$search${index}: String!`).join(', ');
  const searches = indexes.map((index) => {
    return `
    search${index}: search(type: ISSUE, query: $search${index}, first: ${ISSUES_PER_LANGUAGE}) {
      nodes {
        ... on Issue {
          number
          title
          url
          updatedAt
          repository {
            nameWithOwner
            isArchived
            pushedAt
          }
          labels(first: 10) {
            nodes {
              name
            }
          }
          assignees(first: 1) {
            totalCount
          }
          closingPullRequests: closedByPullRequestsReferences(first: 5, includeClosedPrs: false) {
            nodes {
              state
            }
          }
          recentActivity: timelineItems(last: ${TIMELINE_SAMPLE}, itemTypes: [ISSUE_COMMENT, CROSS_REFERENCED_EVENT]) {
            nodes {
              ... on IssueComment {
                createdAt
                body
              }
              ... on CrossReferencedEvent {
                createdAt
                source {
                  ... on PullRequest {
                    state
                  }
                }
              }
            }
          }
        }
      }
    }`;
  });
  return `
  query IssueSearch(${variables}) {${searches.join('')}
    rateLimit {
      cost
    }
  }
`;
}

/**
 * A comment, or a mention from another issue or pull request. Other kinds of timeline items come
 * back as empty objects.
 */
export interface TimelineNode {
  createdAt?: string;
  /** Set for a comment. */
  body?: string;
  /** Set for a mention. Its state is set when the mention came from a pull request. */
  source?: { state?: 'OPEN' | 'CLOSED' | 'MERGED' };
}

/** An open issue that a search found, with what the finder checks to see if it is still free. */
export interface IssueNode {
  number: number;
  title: string;
  url: string;
  updatedAt: string;
  repository: { nameWithOwner: string; isArchived: boolean; pushedAt: string | null };
  labels: { nodes: { name: string }[] };
  assignees: { totalCount: number };
  /** Open pull requests that will close the issue when merged. */
  closingPullRequests: { nodes: { state: 'OPEN' | 'CLOSED' | 'MERGED' }[] };
  /** The latest comments and mentions, oldest first. */
  recentActivity: { nodes: TimelineNode[] };
}

/** One search result for each language, as search0, search1 and so on, and the cost. */
export interface IssueSearchData {
  // Partial because a search result that is not an issue comes back as an empty object.
  [search: `search${number}`]: { nodes: Partial<IssueNode>[] } | undefined;
  rateLimit: { cost: number } | null;
}

/**
 * The variables for issueSearchQuery: one search for each language. The user's own repositories
 * are left out, since the finder is for contributing to other projects. Throws a TypeError for a
 * login or a language that could change the search.
 */
export function issueSearchVariables(
  login: string,
  languages: readonly string[],
): Record<string, string> {
  assertValidLogin(login);
  const labels = ISSUE_LABELS.map((label) => `"${label}"`).join(',');
  return Object.fromEntries(
    languages.map((language, index) => {
      if (!isValidLanguage(language)) {
        throw new TypeError(`"${language}" is not a valid language name.`);
      }
      const search = [
        'is:issue is:open',
        `label:${labels}`,
        `language:"${language}"`,
        'no:assignee -linked:pr archived:false',
        `-user:${login}`,
        'sort:updated-desc',
      ].join(' ');
      return [`search${index}`, search];
    }),
  );
}

/** How many pull requests the score reads from each repository. */
export const SCORE_SAMPLE = 30;

/**
 * The score reads pull requests opened at least this many days ago. Newer ones have not had a
 * fair chance of a reply yet.
 */
export const SCORE_MIN_AGE_DAYS = 7;

/**
 * How many repositories one score request reads. More than this in one request can go past
 * GitHub's resource limits, which ten did in a trial on 2026-12-22.
 */
export const REPOSITORIES_PER_SCORE_QUERY = 5;

/**
 * One search for each repository, in one request: its latest pull requests opened before a
 * date, with who opened them, how they ended, and the first comments and reviews.
 */
export function scoreQuery(repositoryCount: number): string {
  const indexes = Array.from({ length: repositoryCount }, (_, index) => index);
  const variables = indexes.map((index) => `$repo${index}: String!`).join(', ');
  const searches = indexes.map((index) => {
    return `
    repo${index}: search(type: ISSUE, query: $repo${index}, first: ${SCORE_SAMPLE}) {
      nodes {
        ... on PullRequest {
          authorAssociation
          author {
            __typename
          }
          createdAt
          state
          mergedAt
          comments(first: 10) {
            nodes {
              ...Reply
            }
          }
          reviews(first: 5) {
            nodes {
              ...Reply
            }
          }
        }
      }
    }`;
  });
  return `
  query Score(${variables}) {${searches.join('')}
    rateLimit {
      cost
    }
  }

  fragment Reply on Comment {
    authorAssociation
    createdAt
    author {
      __typename
    }
  }
`;
}

/** A comment or a review on a pull request. */
export interface ReplyNode {
  authorAssociation: string;
  createdAt: string;
  /** Null when the account was deleted. */
  author: { __typename: string } | null;
}

/** A pull request the score reads. */
export interface PullRequestNode {
  authorAssociation: string;
  author: { __typename: string } | null;
  createdAt: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  mergedAt: string | null;
  comments: { nodes: ReplyNode[] };
  reviews: { nodes: ReplyNode[] };
}

/** One search result for each repository, as repo0, repo1 and so on, and the cost. */
export interface ScoreData {
  // Partial because a search result that is not a pull request comes back as an empty object.
  [search: `repo${number}`]: { nodes: Partial<PullRequestNode>[] } | undefined;
  rateLimit: { cost: number } | null;
}

/**
 * The variables for scoreQuery: one search for each repository, for pull requests opened at least
 * SCORE_MIN_AGE_DAYS before `now`, the newest first. Throws a TypeError for anything that is not
 * a repository as owner/name.
 */
export function scoreVariables(
  repositories: readonly string[],
  now: number,
): Record<string, string> {
  const before = new Date(now - SCORE_MIN_AGE_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return Object.fromEntries(
    repositories.map((repository, index) => {
      if (!isValidRepository(repository)) {
        throw new TypeError(`"${repository}" is not a repository as owner/name.`);
      }
      return [`repo${index}`, `repo:${repository} is:pr created:<${before} sort:created-desc`];
    }),
  );
}
