# The card

`GET /api/card` answers with an SVG image of a user's progress toward Pull Shark, Starstruck, Galaxy Brain and Pair Extraordinaire, and of whether they likely earned Quickdraw, YOLO and Public Sponsor.

```text
https://github-achievements-card.vercel.app/api/card?user=octocat&theme=dark
```

| Parameter | Values                                                             | Default |
| --------- | ------------------------------------------------------------------ | ------- |
| `user`    | A GitHub username. Required.                                       |         |
| `theme`   | `light` or `dark`                                                  | `light` |
| `hide`    | Badges to leave out, separated by commas, such as `quickdraw,yolo` | none    |

The badge names for `hide` are `pull-shark`, `starstruck`, `galaxy-brain`, `pair-extraordinaire`, `quickdraw`, `yolo` and `public-sponsor`. The card gets shorter for each one left out.

![The start page in dark mode, with the form and the card](images/start-page-dark.jpg)

The [start page](https://github-achievements-card.vercel.app) shows your card and makes a snippet for your profile README. The snippet shows the card in the reader's GitHub theme and links it to your list of free issues at `/u/<you>`. The [README](../README.md) has the same snippet to fill in by hand.

## What it shows

Each badge gets a row with the tier reached, a bar toward the next tier, and the count with what the next tier needs, such as "58 merged pull requests, 70 more for Silver". "Earned" means the plain badge, the tier before Bronze. A count that starts with `~` is an estimate.

Below the rows, Quickdraw, YOLO and Public Sponsor each say "Likely earned" or "Not found", and the icon of a likely earned badge is colored. [badges.md](badges.md) explains how each count is made and how exact it is.

The SVG has `role="img"`, a title and a description that repeats every row, so screen readers can read the whole card. The icons were drawn for this project and are not GitHub's badge artwork.

## Caching

| Response   | Vercel's CDN                                                              | Browsers and GitHub's image proxy |
| ---------- | ------------------------------------------------------------------------- | --------------------------------- |
| Card       | 6 hours, then served for up to 24 more hours while a fresh one is fetched | 1 hour                            |
| Error card | 5 minutes                                                                 | Checked again on every view       |

While people keep viewing a card, it is at most about 7 hours old. If nobody views it for more than 6 hours, the next view still gets the old card while the CDN fetches a fresh one for later views. In the worst case the CDN serves a card that is 30 hours old, and a browser or GitHub's image proxy keeps it for 1 more hour. [ADR 0002](adr/0002-stay-within-the-graphql-rate-limit.md) explains why the app caches this way.

The CDN's times are in a `Vercel-CDN-Cache-Control` header. Vercel reads it and does not pass it on, so browsers and GitHub's image proxy only see `Cache-Control` with the shorter time.

## When something goes wrong

The card always answers with an image, so a README never shows a broken one. When it cannot show progress, it shows an error card that says why:

| Problem                                                    | Example of what the error card says                      |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| No `user`                                                  | Add ?user= and a GitHub username to the address.         |
| Not a valid GitHub username                                | "bad name" is not a valid GitHub username.               |
| A theme other than `light` or `dark`                       | The theme must be light or dark.                         |
| A name in `hide` that is not a badge                       | "stars" is not a badge the card can hide.                |
| `hide` names every badge                                   | hide leaves no badges to show.                           |
| No user with that name                                     | No GitHub user is called octocat-404.                    |
| The rate limit is used up                                  | GitHub's rate limit was reached. Please try again later. |
| GitHub fails, or the server's token is missing or rejected | GitHub could not be reached. Please try again later.     |

Error cards come with status 200 and stay on the CDN for 5 minutes. Vercel's CDN does not cache 400, 429 or 5xx responses, so with those statuses every view of a failing card would reach GitHub again. The server logs the problems that its owner has to fix, such as a missing or rejected token.
