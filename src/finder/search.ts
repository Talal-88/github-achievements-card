import type { GitHubClient } from '../github/client.js';
import {
  issueSearchQuery,
  issueSearchVariables,
  type IssueNode,
  type IssueSearchData,
} from '../github/queries.js';

/** An open issue the finder suggests, in the shape GET /api/issues sends. */
export interface FoundIssue {
  /** The repository as owner/name. */
  repo: string;
  number: number;
  title: string;
  url: string;
  labels: string[];
  updatedAt: string;
}

/**
 * Searches open issues with either label in each language, in one request. An issue found in
 * more than one language is listed once. The most recently updated come first. Throws a
 * TypeError for a login or language that could change the search, and a GitHubError when GitHub
 * fails.
 */
export async function searchIssues(
  client: GitHubClient,
  login: string,
  languages: readonly string[],
): Promise<IssueNode[]> {
  if (languages.length === 0) {
    return [];
  }
  const data = await client.query<IssueSearchData>(
    issueSearchQuery(languages.length),
    issueSearchVariables(login, languages),
  );
  const byUrl = new Map<string, IssueNode>();
  for (const index of languages.keys()) {
    for (const node of data[`search${index}`]?.nodes ?? []) {
      if (isIssue(node)) {
        byUrl.set(node.url, node);
      }
    }
  }
  return [...byUrl.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/** The issue in the shape the API sends. */
export function toFoundIssue(issue: IssueNode): FoundIssue {
  return {
    repo: issue.repository.nameWithOwner,
    number: issue.number,
    title: issue.title,
    url: issue.url,
    labels: issue.labels.nodes.map(({ name }) => name),
    updatedAt: issue.updatedAt,
  };
}

function isIssue(node: Partial<IssueNode>): node is IssueNode {
  return typeof node.number === 'number' && typeof node.url === 'string';
}
