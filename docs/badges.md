# How the badges are counted

GitHub has no API for achievements, so the app counts the activity each badge rewards, using GitHub's GraphQL API and public data only. Then it compares each count with the tiers in [`src/badges/rules.ts`](../src/badges/rules.ts).

## Pull Shark, Starstruck and Galaxy Brain

One GraphQL request gets every count on the card, Pair Extraordinaire's included. It cost 1 point of the 5,000 points an hour that a token gets, measured on 2026-12-16 with `npm run record-fixtures`.

| Badge        | GitHub rewards                                    | The app counts                                                                   | Tiers              | How exact                                                                                    |
| ------------ | ------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| Pull Shark   | Pull requests you opened that were merged         | The results of the search `is:pr is:merged is:public author:<you>`               | 2, 16, 128, 1024   | Public repositories only. If GitHub also counts private ones, the real number can be higher. |
| Starstruck   | A repository you created that many people starred | Stars on your most-starred public repository that you own and that is not a fork | 16, 128, 512, 4096 | Repositories you created inside an organization are not counted.                             |
| Galaxy Brain | Answers that were accepted in discussions         | Your discussion comments that were marked as the answer                          | 2, 8, 16, 32       | Public repositories only. If GitHub also counts private ones, the real number can be higher. |

The four tiers are the plain badge, then Bronze, Silver and Gold, which GitHub shows as x2, x3 and x4.

## Pair Extraordinaire (an estimate)

GitHub gives Pair Extraordinaire for co-authored commits in merged pull requests. A commit names a co-author with a `Co-authored-by: Name <email>` line at the end of its message. [Community reports](https://github.com/orgs/community/discussions/20481) say that once the pull request is merged, both the commit's author and the co-author get credit, as long as the email belongs to a GitHub account. The tiers count pull requests: 1, 10, 24 and 48.

The app takes the 50 merged public pull requests you opened most recently, from the same search as Pull Shark, and counts the ones with at least one commit that has that line. It reads the first 100 commits of each pull request.

The card marks this count with `~`, because the real number can be higher or lower:

- It misses pull requests older than those 50, and pull requests that someone else opened where you are only the co-author.
- It can't tell whether a co-author's email belongs to a GitHub account, so it can count a pull request that GitHub doesn't.

## Where the tier numbers come from

GitHub does not publish them. The app takes them from a [community list](https://github.com/Schweinepriester/github-profile-achievements) that records what people see on their profiles, and keeps them in one file so they are easy to change. If GitHub awards a tier at a different count, please open an issue.

## Try it

With a token in `.env` ([.env.example](../.env.example) explains how), run:

```powershell
npm run badges -- <github-login>
```

## Coming next

Quickdraw, YOLO and Public Sponsor come next. They will show as "likely earned" or "not found".
