# How the badges are counted

GitHub has no API for achievements, so the app counts the activity each badge rewards, using GitHub's GraphQL API and public data only. Then it compares each count with the tiers in [`src/badges/rules.ts`](../src/badges/rules.ts).

One GraphQL request gets everything the card shows. It cost 1 point of the 5,000 points an hour that a token gets, measured on 2026-12-16 with `npm run record-fixtures`.

## Pull Shark, Starstruck and Galaxy Brain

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

## Quickdraw, YOLO and Public Sponsor

These badges have no tiers, and GitHub doesn't say exactly what earns them. The app looks in your recent public activity for what people report earns each one. The card says "Likely earned" when it finds it and "Not found" when it doesn't. "Not found" doesn't mean you don't have the badge, because the app reads only part of your history.

| Badge          | The app looks for                                                                                                     | It reads                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Quickdraw      | An issue or pull request you opened that was closed within 5 minutes, without a merge                                 | Your 100 latest closed issues and your 100 latest pull requests closed without a merge |
| YOLO           | A pull request you opened and merged yourself after asking a person or a team for a review, before anyone reviewed it | Your 50 latest merged pull requests that have no review                                |
| Public Sponsor | A public sponsorship through GitHub Sponsors, current or past                                                         | Up to 100 of your sponsorships                                                         |

Where the rules come from:

- **Quickdraw:** in a check on a real account, an issue closed within 5 minutes earned the badge, but a pull request merged 2.5 minutes after it was opened did not. So merges don't count. The app doesn't check who closed the issue, so one that someone else closed counts too.
- **YOLO:** [community reports](https://github.com/orgs/community/discussions/39281) say merging your own pull request isn't enough. You have to ask someone for a review, then merge before they review it. The app doesn't count a review asked from a bot.
- **Public Sponsor:** only public sponsorships count, so the card can't give away a private one.

## Where the tier numbers come from

GitHub does not publish them. The app takes them from a [community list](https://github.com/Schweinepriester/github-profile-achievements) that records what people see on their profiles, and keeps them in one file so they are easy to change. If GitHub awards a tier at a different count, please open an issue.

## Try it

With a token in `.env` ([.env.example](../.env.example) explains how), run:

```powershell
npm run badges -- <github-login>
```
