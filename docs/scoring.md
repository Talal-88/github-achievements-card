# The responsiveness score

A free issue is only worth your time if the project will look at your pull request. So the finder grades each issue's repository by how it answered recent pull requests from people outside the project.

## The sample

For each repository, the app searches:

```text
repo:<owner>/<name> is:pr created:<a week ago> sort:created-desc
```

It reads the 30 most recent pull requests that are at least a week old. Newer ones haven't had a fair chance of a reply yet. From those, it keeps the ones opened by people outside the project, which GitHub marks as `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, `FIRST_TIMER` or `NONE`. Pull requests from bots are left out.

For each of those, the first reply is the earliest of:

- a comment or review by someone GitHub marks as `OWNER`, `MEMBER` or `COLLABORATOR`, and not a bot,
- the merge.

It reads the first 10 comments and the first 5 reviews of each pull request. A repository that answers only after many bot comments can look slower than it is.

One request reads up to 5 repositories. In a trial on 2026-12-22, 10 repositories in one request went past GitHub's resource limits, while 5 cost 3 points and took about 4 seconds. The recorded fixture for 2 repositories cost 1 point.

## The grades

From the sample, the app works out:

- **Reply rate:** the share of outside pull requests that got a first reply.
- **Median first reply:** the middle time from opening to the first reply, among those that got one.
- **Merge rate:** the share of closed or merged outside pull requests that were merged.

Then it gives one grade, the first that fits:

| Grade      | When                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------- |
| `unknown`  | fewer than 5 outside pull requests in the sample                                          |
| `unlikely` | a reply to fewer than 30% of them, or fewer than 20% merged once at least 5 have finished |
| `good`     | a median first reply within 3 days, and at least half merged                              |
| `slow`     | everything else                                                                           |

The thresholds are in [`src/finder/score.ts`](../src/finder/score.ts), and tests check each one.

`unlikely` was called "dead" in the first plan. The trial showed why that word is wrong: one well-known repository replied to outside pull requests within an hour but merged none of the 27 in its sample. It is very much alive, but a pull request from a newcomer is unlikely to land there.

The grades describe the sample, not the project. A repository with few outside contributors is often `unknown`, and one that mostly gets pull requests from bots can be `unknown` even when it is busy.

## How the finder uses the grades

`/api/issues` lists issues from `good` repositories first, then `slow`, then `unknown`. Issues from `unlikely` repositories are hidden, and the answer says how many with `hidden`. With `all=true` they come last. [finder.md](finder.md) describes the answer.

Grades change slowly, so each running copy of the app keeps a repository's grade in memory for a day, and a user's languages for 6 hours. The memory is lost when Vercel starts a new copy, so this only saves requests: an answer can always be worked out again.

Grading makes an uncached answer slower. On the dev server on 2026-12-22, a first answer for one user took about 10 seconds: the languages, then the search, then the grades, each waiting for the one before. A second list that needed one new grade took about 5 seconds. Vercel's CDN then serves the same list for an hour without asking GitHub.
