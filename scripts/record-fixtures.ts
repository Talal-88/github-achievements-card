/**
 * Records real GitHub API responses as test fixtures, so the tests can run offline.
 *
 *   npm run record-fixtures -- <your-github-login>
 *
 * It needs GITHUB_TOKEN in .env, as .env.example explains. Check the diff before you commit:
 * fixtures must hold only public data: your own account's, and the public issues a search finds.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import {
  BADGE_COUNTS_QUERY,
  badgeCountsVariables,
  issueSearchQuery,
  issueSearchVariables,
  LANGUAGES_QUERY,
  languagesVariables,
  scoreQuery,
  scoreVariables,
} from '../src/github/queries.js';
import { isValidLogin } from '../src/lib/validate.js';

/** A login that no account has, for the not-found case. */
const UNKNOWN_LOGIN = 'no-such-user-for-fixtures';
/** The languages the issue search fixture searches. */
const ISSUE_SEARCH_LANGUAGES = ['TypeScript', 'Python'];
/** The repositories the score fixture reads: one that merges often, one that rarely does. */
const SCORE_REPOSITORIES = ['sindresorhus/ky', 'pallets/flask'];
const FIXTURES_DIR = new URL('../test/fixtures/', import.meta.url);

interface Recording {
  name: string;
  query: string;
  variables: Record<string, unknown>;
}

interface Captured {
  status: number;
  body: unknown;
}

const login = process.argv[2];
const token = process.env.GITHUB_TOKEN;
if (!login || !isValidLogin(login) || !token) {
  console.error('Usage: npm run record-fixtures -- <your-github-login>');
  console.error('It needs GITHUB_TOKEN in .env, as .env.example explains.');
  process.exit(1);
}

const recordings: Recording[] = [
  { name: 'badge-counts', query: BADGE_COUNTS_QUERY, variables: badgeCountsVariables(login) },
  {
    name: 'badge-counts-unknown-user',
    query: BADGE_COUNTS_QUERY,
    variables: badgeCountsVariables(UNKNOWN_LOGIN),
  },
  { name: 'languages', query: LANGUAGES_QUERY, variables: languagesVariables(login) },
  {
    // Fixed languages, so the recording does not change with the account's repositories.
    name: 'issue-search',
    query: issueSearchQuery(ISSUE_SEARCH_LANGUAGES.length),
    variables: issueSearchVariables(login, ISSUE_SEARCH_LANGUAGES),
  },
  {
    name: 'score',
    query: scoreQuery(SCORE_REPOSITORIES.length),
    variables: scoreVariables(SCORE_REPOSITORIES, Date.now()),
  },
];

await mkdir(FIXTURES_DIR, { recursive: true });
const recordedAt = new Date().toISOString().slice(0, 10);

for (const { name, query, variables } of recordings) {
  // Runs the query through the real client and keeps a copy of what GitHub sent back.
  const captured: Captured[] = [];
  const recordingFetch: typeof fetch = async (input, init) => {
    const response = await fetch(input, init);
    captured.push({ status: response.status, body: await response.clone().json() });
    return response;
  };

  let outcome = 'recorded';
  try {
    await createGitHubClient({ token, fetch: recordingFetch }).query(query, variables);
  } catch (error) {
    if (!(error instanceof GitHubError)) {
      throw error;
    }
    outcome = `recorded GitHub's error as it is (${error.kind})`;
  }

  const response = captured[0];
  if (response === undefined) {
    throw new Error(`${name}: GitHub sent no response to record.`);
  }
  const file = new URL(`${name}.json`, FIXTURES_DIR);
  const path = fileURLToPath(file);
  const fixture = { recordedAt, variables, status: response.status, body: response.body };
  const text = await format(JSON.stringify(fixture), {
    ...(await resolveConfig(path)),
    filepath: path,
  });
  await writeFile(file, text);
  console.log(`${name}: ${outcome}, cost ${costOf(response.body)} point(s).`);
}

/** The cost GitHub reported in the response's rateLimit field. */
function costOf(body: unknown): string {
  if (typeof body !== 'object' || body === null) {
    return 'unknown';
  }
  const { data } = body as { data?: { rateLimit?: { cost?: number } | null } | null };
  return String(data?.rateLimit?.cost ?? 'unknown');
}
