/**
 * Measures the app for docs/EVALUATION.md.
 *
 *   npm run measure -- latency [base-url]   times the live site, cached and uncached
 *   npm run measure -- cost <login>...      adds up the GraphQL points a card and a list cost
 *
 * Latency requests go to the site from this machine, so the numbers include its network. An
 * uncached request adds a random `v=` parameter, which the app ignores but Vercel's CDN treats as
 * a new address. Requests are a second apart, and uncached ones 5 seconds apart: a quick burst of
 * new addresses looks like an attack, and Vercel's firewall blocked this script with 403s when it
 * sent one on 2026-12-22. Every answer's x-vercel-cache header is checked, so a number is only counted as
 * cached or uncached when Vercel says it was. Each uncached request costs the site's token points.
 *
 * Cost runs the app's own code here, with GITHUB_TOKEN from .env, and adds up the `rateLimit {
 * cost }` that GitHub reports for each query. It never prints the token.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { fetchBadgeCounts } from '../src/badges/compute.js';
import { createFinderCaches, findIssues } from '../src/finder/find.js';
import { createGitHubClient } from '../src/github/client.js';
import { isValidLogin } from '../src/lib/validate.js';
import { summarize, type Summary } from './lib/stats.js';

const run = promisify(execFile);
const DEFAULT_BASE = 'https://github-achievements-card.vercel.app';
const [mode, ...rest] = process.argv.slice(2);

if (mode === 'latency') {
  await measureLatency(rest[0] ?? DEFAULT_BASE);
} else if (mode === 'cost' && rest.length > 0 && rest.every(isValidLogin)) {
  await measureCost(rest);
} else {
  console.error('Usage: npm run measure -- latency [base-url]');
  console.error('       npm run measure -- cost <login>...');
  process.exit(1);
}

/**
 * One timed request with curl: the time to the whole body, and what Vercel's cache said. It uses
 * curl rather than Node's fetch because Vercel's firewall kept challenging Node's fetch from this
 * machine after an earlier burst on 2026-12-22, while curl and GitHub's image proxy got through.
 */
async function timed(url: string): Promise<{ ms: number; cache: string; status: number }> {
  await new Promise((resolve) => setTimeout(resolve, url.includes('v=') ? 5000 : 1000));
  const { stdout } = await run('curl', [
    '--silent',
    '--output',
    process.platform === 'win32' ? 'NUL' : '/dev/null',
    '--dump-header',
    '-',
    '--write-out',
    '\ntime=%{time_total} status=%{http_code}',
    url,
  ]);
  const header = (name: string) =>
    new RegExp(`^${name}:\\s*(\\S+)`, 'im').exec(stdout)?.[1] ?? undefined;
  const time = /time=([\d.]+) status=(\d+)/.exec(stdout);
  return {
    ms: Number(time?.[1] ?? Number.NaN) * 1000,
    cache: header('x-vercel-cache') ?? `none, mitigated: ${header('x-vercel-mitigated') ?? 'no'}`,
    status: Number(time?.[2] ?? 0),
  };
}

async function series(name: string, urls: string[], expected: string): Promise<void> {
  const times: number[] = [];
  const other: string[] = [];
  for (const url of urls) {
    const { ms, cache, status } = await timed(url);
    if (status === 200 && cache === expected) {
      times.push(ms);
    } else {
      other.push(`${status} ${cache}`);
    }
  }
  console.log(row(name, expected, times.length > 0 ? summarize(times) : null));
  if (other.length > 0) {
    console.log(`  left out ${other.length}: ${other.join(', ')}`);
  }
}

function row(name: string, cache: string, summary: Summary | null): string {
  if (summary === null) {
    return `| ${name} | ${cache} | 0 | | | |`;
  }
  const ms = (value: number) => `${Math.round(value)} ms`;
  return `| ${name} | ${cache} | ${summary.count} | ${ms(summary.median)} | ${ms(summary.p95)} | ${ms(summary.min)} to ${ms(summary.max)} |`;
}

async function measureLatency(base: string): Promise<void> {
  const login = 'octocat';
  const card = `${base}/api/card?user=${login}`;
  const page = `${base}/u/${login}`;
  const fresh = (url: string) => `${url}${url.includes('?') ? '&' : '?'}v=${randomUUID()}`;
  const repeat = (url: string, count: number) => Array.from({ length: count }, () => url);

  console.log(`Measured ${new Date().toISOString()} against ${base}\n`);
  console.log('| Request | Vercel cache | Count | Median | p95 | Range |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  // Warm the cached addresses first, so the timed requests can be cache hits.
  await timed(card);
  await timed(page);
  await series('Card', repeat(card, 30), 'HIT');
  await series('Card', repeat(card, 15).map(fresh), 'MISS');
  await series('Finder page', repeat(page, 30), 'HIT');
  await series('Finder page', repeat(page, 5).map(fresh), 'MISS');
}

async function measureCost(logins: string[]): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.error('It needs GITHUB_TOKEN in .env, as .env.example explains.');
    process.exit(1);
  }
  let points = 0;
  let requests = 0;
  const counting: typeof fetch = async (input, init) => {
    const res = await fetch(input, init);
    const body = (await res
      .clone()
      .json()
      .catch(() => null)) as {
      data?: { rateLimit?: { cost?: number } | null };
    } | null;
    requests += 1;
    points += body?.data?.rateLimit?.cost ?? 0;
    return res;
  };
  const client = createGitHubClient({ token, fetch: counting });
  const measure = async (run: () => Promise<unknown>) => {
    [points, requests] = [0, 0];
    const start = performance.now();
    await run();
    return `${points} points in ${requests} requests, ${((performance.now() - start) / 1000).toFixed(1)} s`;
  };

  console.log(`Measured ${new Date().toISOString()}\n`);
  for (const login of logins) {
    const caches = createFinderCaches();
    const options = { languages: [], limit: 10, includeUnlikely: false, now: Date.now(), caches };
    console.log(`${login}`);
    console.log(`  card:                 ${await measure(() => fetchBadgeCounts(client, login))}`);
    console.log(
      `  list, nothing cached: ${await measure(() => findIssues(client, login, options))}`,
    );
    console.log(
      `  list, again:          ${await measure(() => findIssues(client, login, options))}`,
    );
  }
}
