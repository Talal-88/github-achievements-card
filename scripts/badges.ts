/**
 * Prints badge progress for any GitHub user, from the real API.
 *
 *   npm run badges -- <github-login>
 *
 * It needs GITHUB_TOKEN in .env, as .env.example explains.
 */
import { badgeProgress, fetchBadgeCounts } from '../src/badges/compute.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import { isValidLogin } from '../src/lib/validate.js';

const login = process.argv[2];
const token = process.env.GITHUB_TOKEN;
if (!login || !token) {
  console.error('Usage: npm run badges -- <github-login>');
  console.error('It needs GITHUB_TOKEN in .env, as .env.example explains.');
  process.exit(1);
}
if (!isValidLogin(login)) {
  console.error(`"${login}" is not a valid GitHub username.`);
  process.exit(1);
}

const client = createGitHubClient({ token });
try {
  const counts = await fetchBadgeCounts(client, login);
  console.log(`Badge progress for ${counts.login}\n`);
  for (const { badge, progress } of badgeProgress(counts)) {
    const amount =
      progress.next === null
        ? `${progress.count} ${badge.unit}`
        : `${progress.count} / ${progress.next.target} ${badge.unit}`;
    const reached = progress.tier === null ? 'no tier yet' : `${progress.tier} reached`;
    const next =
      progress.next === null
        ? 'that is the top tier'
        : `${progress.next.remaining} more for ${progress.next.tier}`;
    console.log(`${badge.name.padEnd(14)} ${amount.padEnd(32)} ${reached}, ${next}`);
  }
  if (counts.topRepository !== null) {
    console.log(`\nStarstruck counts the stars on ${counts.topRepository}.`);
  }
  const rateLimit = client.rateLimit();
  if (rateLimit !== null) {
    console.log(`GitHub API points left this hour: ${rateLimit.remaining} of ${rateLimit.limit}.`);
  }
} catch (error) {
  if (!(error instanceof GitHubError)) {
    throw error;
  }
  console.error(`Could not get the counts (${error.kind}): ${error.message}`);
  // exitCode instead of process.exit(): exiting while fetch's sockets are still closing can crash
  // Node on Windows with a libuv assertion.
  process.exitCode = 1;
}
