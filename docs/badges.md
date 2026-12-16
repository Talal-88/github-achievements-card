# How the badges are counted

GitHub has no API for achievements, so the app counts the activity each badge rewards, using GitHub's GraphQL API and public data only. Then it compares each count with the tiers in [`src/badges/rules.ts`](../src/badges/rules.ts).

## Pull Shark, Starstruck and Galaxy Brain

One GraphQL request gets all three counts. It cost 1 point of the 5,000 points an hour that a token gets, measured on 2026-12-16 with `npm run record-fixtures`.

| Badge        | GitHub rewards                                    | The app counts                                                                   | Tiers              | How exact                                                                                    |
| ------------ | ------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| Pull Shark   | Pull requests you opened that were merged         | The results of the search `is:pr is:merged is:public author:<you>`               | 2, 16, 128, 1024   | Public repositories only. If GitHub also counts private ones, the real number can be higher. |
| Starstruck   | A repository you created that many people starred | Stars on your most-starred public repository that you own and that is not a fork | 16, 128, 512, 4096 | Repositories you created inside an organization are not counted.                             |
| Galaxy Brain | Answers that were accepted in discussions         | Your discussion comments that were marked as the answer                          | 2, 8, 16, 32       | Public repositories only. If GitHub also counts private ones, the real number can be higher. |

The four tiers are the plain badge, then Bronze, Silver and Gold, which GitHub shows as x2, x3 and x4.

## Where the tier numbers come from

GitHub does not publish them. The app takes them from a [community list](https://github.com/Schweinepriester/github-profile-achievements) that records what people see on their profiles, and keeps them in one file so they are easy to change. If GitHub awards a tier at a different count, please open an issue.

## Try it

With a token in `.env` ([.env.example](../.env.example) explains how), run:

```powershell
npm run badges -- <github-login>
```

## Coming next

Pair Extraordinaire, Quickdraw, YOLO and Public Sponsor come in v0.4.0. Pair Extraordinaire will be an estimate, and the one-time badges will show as "likely earned" or "not found".
