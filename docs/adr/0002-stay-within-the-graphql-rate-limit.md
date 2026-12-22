# 0002. Stay within the GraphQL rate limit

Date: 2026-12-16
Status: Accepted

## Context

GitHub's [GraphQL rate limits](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api) give each user 5,000 points an hour, and requests made with that user's personal access tokens count toward it. To predict a query's cost, GitHub adds up the requests that each connection in it could need, divides by 100 and rounds, with a minimum of 1 point. Secondary limits apply too, such as 2,000 points a minute for the GraphQL endpoint and 100 concurrent requests.

When the hourly points run out, GitHub answers with status 200, an error and `x-ratelimit-remaining: 0`. A secondary limit comes back with status 200 or 403, and sometimes a `retry-after` header. The docs warn that an integration that keeps sending requests while it is rate limited may be banned. A query that runs longer than 10 seconds fails with 502 or 504, and GitHub takes extra points from the next hour's limit.

The app uses one token for every visitor. Every request that misses the cache spends points from the same budget.

## Options

1. Call GitHub on every request. It is simple, but a popular card or a crawler could use up the hourly points quickly.
2. Keep responses in a database or key-value store. It gives full control, but it is one more service to run.
3. Ask each visitor to sign in, so their own limit pays. It needs accounts, which [0001](0001-use-only-the-github-api.md) avoids.
4. Keep each request cheap, let the CDN cache responses, and stop calling GitHub well before the limit runs out.

## Decision

Use option 4:

- **Cheap queries.** A card needs one request. The badge counts query costs 1 point, measured on 2026-12-16 with `npm run record-fixtures`, and a test checks the recorded cost. Every new query is measured before it is used. In a trial run on the same day, reading the co-authors of 50 merged pull requests through `Commit.authors` cost 51 points, while reading the same commits' messages cost 1 point. So Pair Extraordinaire uses the messages. From v0.4.0 the same query also looks for the one-time badges and still costs 1 point. A list of issues needs two requests: the user's languages cost 1 point and the searches 2 points, measured on 2026-12-17. From v0.5.0 it also grades up to 10 repositories, 5 to a request. In a trial on 2026-12-22, grading 5 repositories cost 3 points, so a list where nothing is cached costs up to about 9 points. Grades are kept in memory for a day and languages for 6 hours, which brings a repeat list closer to the 2 points of the search.
- **CDN caching.** From v0.3.0, Vercel's CDN keeps each response as long as its `Vercel-CDN-Cache-Control` header says. A card is kept for 6 hours, then for up to 24 more hours while a fresh one is fetched in the background. An error is kept for 5 minutes.
- **A reserve.** The client reads the remaining points from the rate limit headers of every response. While fewer than 500 are left, it stops calling GitHub until the hour resets. Those requests get a "try again later" answer, and cached responses keep working.
- **Waiting when told to.** After a rate limit, the client sends nothing more until the wait GitHub's docs advise has passed. That wait is the `retry-after` time if it is set, the reset time when no points are left, or one minute otherwise. It never retries within a request.
- **A 10-second timeout**, which is GitHub's own limit for a query.

## Consequences

- With 1 point per card and 500 points kept in reserve, one token can serve at most 4,500 card requests an hour that miss the cache, or about 500 lists of issues when no grade or language is in memory.
- Each running copy of the app tracks the limit on its own, and the token owner's other tools spend the same points. The reserve leaves room for what one copy cannot see.
- A card can be several hours old, and up to 30 hours old in the worst case. That is fine for counts that change slowly.
- People who self-host use their own token, and so their own limit.
- A new query needs a recorded cost before it ships.
