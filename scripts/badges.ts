/**
 * Prints badge progress for any GitHub user, from the real API.
 *
 *   npm run badges -- <github-login>
 *
 * It needs GITHUB_TOKEN in .env, as .env.example explains.
 */
import { badgeProgress, fetchBadgeCounts, onceBadgeStatus } from '../src/badges/compute.js';
import { onceLabel, progressDetail, tierLabel } from '../src/badges/describe.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import { CO_AUTHOR_SAMPLE } from '../src/github/queries.js';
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
  for (const { badge, progress, estimate } of badgeProgress(counts)) {
    const tier = tierLabel(progress).padEnd(15);
    console.log(`${badge.name.padEnd(20)} ${tier} ${progressDetail(badge, progress, estimate)}`);
  }
  for (const { badge, likelyEarned } of onceBadgeStatus(counts)) {
    console.log(
      `${badge.name.padEnd(20)} ${onceLabel(likelyEarned).padEnd(15)} ${badge.description}`,
    );
  }
  console.log('');
  if (counts.topRepository !== null) {
    console.log(`Starstruck counts the stars on ${counts.topRepository}.`);
  }
  console.log(
    `Pair Extraordinaire (~) is an estimate from the latest ${CO_AUTHOR_SAMPLE} merged pull requests.`,
  );
  console.log('Quickdraw, YOLO and Public Sponsor are read from recent public activity only.');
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
