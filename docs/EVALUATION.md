# Evaluation

Every number here comes from a real run on 2026-12-22, against version 0.6.0 and the fixes released with 1.0.0. Each section says how it was measured, and [the last section](#run-it-again) has the commands to measure it again.

| What                         | Result                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| Cost of a card               | 1 GraphQL point, 1 request                                          |
| Cost of a list of issues     | 9 points with nothing in memory, 2 points with the grades in memory |
| Cached card, live site       | median 49 ms, p95 70 ms (30 requests)                               |
| Free issues, checked by hand | 26 of 30 free when listed, 24 of them a real task                   |
| Tests                        | 353, with 99.2% of lines and 96.1% of branches covered              |
| Lighthouse accessibility     | 100 on the start page and the finder page                           |

## GraphQL cost

`npm run measure -- cost` runs the app's own code on this machine with a read-only token, and adds up the `rateLimit { cost }` that GitHub reports for each query. It measured five public accounts: Talal-88, octocat, sindresorhus, torvalds and gaearon.

| Request                           | Points | Requests to GitHub | Time, slowest to fastest |
| --------------------------------- | ------ | ------------------ | ------------------------ |
| Card                              | 1      | 1                  | 1.1 to 6.4 s             |
| List of issues, nothing in memory | 9      | 4                  | 6.5 to 11.3 s            |
| The same list again               | 2      | 1                  | 3.1 to 4.4 s             |

All five accounts cost the same points. The times are mostly GitHub's: the badge query searches four kinds of pull requests and issues, and a list runs one search per language. With 500 points kept in reserve, one token can serve about 4,500 uncached cards an hour, or about 500 lists when no grade is in memory. Vercel's CDN answers repeat requests without asking GitHub at all. [ADR 0002](adr/0002-stay-within-the-graphql-rate-limit.md) explains the budget.

## Speed of the live site

`npm run measure -- latency` times requests to the live site from one home connection. Vercel served them from its Mumbai edge, with the function in Washington, D.C., as the `x-vercel-id` header showed. A request counts as cached or uncached only when the `x-vercel-cache` header says so.

| Request     | Vercel cache | Requests | Median   | p95    | Notes                                              |
| ----------- | ------------ | -------- | -------- | ------ | -------------------------------------------------- |
| Card        | HIT          | 30       | 49 ms    | 70 ms  | Node's fetch, one connection kept open             |
| Card        | HIT          | 27       | 171 ms   | 215 ms | curl, a new connection and TLS handshake each time |
| Card        | MISS         | 1        | 1,069 ms |        | Too few to give a median                           |
| Finder page | HIT          | 1        | 399 ms   |        | Checked after the 0.6.0 release                    |
| Finder page | MISS         | 1        | 9,083 ms |        | The same check, the first request                  |

The plan's goal was a cached card in under a second, and it loads in well under that. The uncached numbers are single requests, so they only show the size: about a second for a card and about 9 seconds for a finder page that has nothing in memory.

The run could not finish. After a burst of uncached requests, each to a new address, Vercel's firewall started answering this machine with `403` and `x-vercel-mitigated: challenge`, first for Node's fetch and later for curl too. The script now waits a second between requests and five seconds between uncached ones. The block stayed on this one machine: GitHub's image proxy kept getting the card with status 200, so profile READMEs were not affected. The firewall is also what keeps one client from spending the site's token with uncached requests.

## Is the issue still free?

The finder ran with the app's own code for three searches: the top languages of one account (Python, TypeScript and JavaScript), Go, Rust and Java, and C#, PHP and Ruby. That gave 73 different issues from 27 repositories. The first 10 of each search, in the order the page shows them, were then read one by one: the comments, the assignees, and the pull requests that mention or close each issue.

| Verdict                                        | Issues |
| ---------------------------------------------- | ------ |
| Free, and a task someone could pick up         | 24     |
| Free, but a tracking list rather than one task | 2      |
| Someone was already working on it              | 3      |
| Partly done by pull requests that were merged  | 1      |

So 26 of 30 were free when the finder listed them, and 24 of 30 were worth a newcomer's time. A fifth issue got a claim 7 seconds after the search ran, which shows how quickly some go.

The four misses:

- **"has applied to work on this issue":** a contributor program posts this when someone applies. No pattern matched it, so 1.0.0 counts it as a claim.
- **A bot's claim ledger:** a project records claims in a bot comment made of HTML comments. The finder can't read every project's tooling.
- **Work in comments:** a contributor had posted packaging updates for months without ever writing a claim phrase.
- **Merged pull requests:** two merged pull requests covered part of an issue that was left open. The finder only looks for open ones.

Two repositories gave 17 of the 30 issues, because each had opened many labeled issues that day and the finder lists the most recently updated first. A busy repository can fill most of a list.

## Badge numbers

The badge rules are not published by GitHub, so the card follows a community list, and [badges.md](badges.md) says how exact each count is. Pull Shark, Starstruck and Galaxy Brain are counts from the API. Pair Extraordinaire is an estimate from 50 pull requests, and Quickdraw, YOLO and Public Sponsor are signs of a likely earned badge, not proof.

## Tests

`npm run coverage` ran 353 tests in 25 files, with 99.2% of lines, 96.1% of branches and 98.9% of functions covered. The tests never reach GitHub: they use responses recorded with `npm run record-fixtures`, and any unexpected network request fails the test.

## Lighthouse

Lighthouse 13.9.1 ran with its default settings, which emulate a phone on a slow network, against the dev server on this machine, which runs the same code as the live site.

| Page        | Performance | Accessibility | Best practices | SEO |
| ----------- | ----------- | ------------- | -------------- | --- |
| Start page  | 100         | 100           | 100            | 92  |
| Finder page | 82          | 100           | 100            | 91  |

The first run found a `404` in the console on every page, from the `/favicon.ico` that browsers ask for, so 1.0.0 serves an icon and a `robots.txt`.

- **Finder performance:** the dev server has no CDN, so every load ran the search on GitHub, and the page took 4.3 seconds to start arriving. On the live site, a cached finder page took 0.4 seconds, as the speed table shows.
- **SEO:** Lighthouse fetches `robots.txt` from inside the page, and the page's Content-Security-Policy blocks that fetch, as it blocks every request a page could make. Crawlers fetch `robots.txt` directly, and it is served.

## Run it again

```powershell
npm run measure -- cost octocat
```

```powershell
npm run measure -- latency
```

```powershell
npm run coverage
```

```powershell
npx lighthouse http://localhost:3000/u/octocat --view
```

The cost run needs `GITHUB_TOKEN` in `.env`. Each uncached request in the latency run costs the live site's token points, so keep it to occasional runs.
