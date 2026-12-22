# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-22

The first stable release: the card, the start page, the finder and its grades, measured. `docs/EVALUATION.md` has the numbers and how each was measured.

### Added

- `npm run measure`, which times the live site and adds up the GraphQL points a card and a list cost.
- `docs/EVALUATION.md`: the cost of a card and a list, the speed of the live site, a hand check of 30 listed issues, test coverage and Lighthouse scores.
- `/robots.txt` and a site icon.
- Screenshots of the finder and start pages in the docs.

### Fixed

- A comment saying someone "has applied to work on this issue", which contributor programs post, now counts as a claim. A hand check found an issue the finder listed although someone had applied for it.

## [0.6.0] - 2026-12-22

The app has pages now: a start page that makes the README snippet, and a page for the issue finder.

### Added

- A start page at `/` that shows your card in both themes and makes a snippet for your profile README with the site's own address.
- A finder page at `/u/<user>` that lists up to 30 free issues with each repository's grade, and a form for other languages.
- `hide` on `/api/card`, such as `hide=quickdraw,yolo`, to leave badges out.
- Pages for unknown addresses and unexpected errors, for browsers. Other clients still get JSON.
- `docs/self-hosting.md` and a Deploy with Vercel button, for running a copy with your own token.

### Changed

- The README snippet links the card to your finder page instead of this repository.
- Every answer except the card sends a Content-Security-Policy and other security headers. The pages run no scripts.

## [0.5.0] - 2026-12-22

Each issue the finder lists now says how its repository answers pull requests from people outside the project.

### Added

- A grade for each issue's repository: `good`, `slow`, `unlikely` or `unknown`, with the reply rate, the median time to a first reply and the merge rate. They come from the repository's 30 latest pull requests opened at least a week ago, without bots. `docs/scoring.md` explains the rules.
- `all=true` on `/api/issues`, to list issues from `unlikely` repositories too.

### Changed

- `/api/issues` lists issues from the best graded repositories first, hides `unlikely` ones and says how many in `hidden`. It grades at most 10 repositories in an answer, so a list can be shorter than `limit`.
- Grades are kept in memory for a day and a user's languages for 6 hours.

## [0.4.0] - 2026-12-17

The card shows every badge, and a first version of the issue finder answers as JSON.

### Added

- Pair Extraordinaire on the card: an estimate, marked with `~`, from the co-authored commits in the user's 50 latest merged pull requests.
- Quickdraw, YOLO and Public Sponsor on the card, as "Likely earned" or "Not found", from signs in recent public activity. `docs/badges.md` explains each rule and where it comes from.
- `GET /api/issues?user=<login>&lang=&limit=`, which lists open `good first issue` and `help wanted` issues in the user's top 3 languages. It leaves out issues that are assigned, have an open pull request, sit in an archived or quiet repository, or were claimed in a recent comment. `docs/finder.md` explains the search, the checks, the answer and the errors.

### Changed

- The badge query also reads commit messages, closed issues and pull requests, review requests and sponsorships. It still costs 1 point.
- Only public sponsorships count, so the card can't give away a private one.

## [0.3.0] - 2026-12-16

The app serves the card. `/api/card?user=<login>` answers with an SVG of a user's progress toward Pull Shark, Starstruck and Galaxy Brain, ready for a profile README.

### Added

- `GET /api/card?user=<login>&theme=light|dark`, which draws the card. Each badge gets the tier reached, a bar toward the next tier and how many more it needs. The username and theme are checked before anything reaches GitHub.
- Light and dark themes. The README snippet uses `<picture>`, so readers see the one that matches their GitHub theme.
- An error card that says what went wrong, such as an unknown user or a rate limit, in place of a broken image.
- Cache headers. Vercel's CDN keeps a card for 6 hours and serves it for up to 24 more while it fetches a fresh one. Browsers and GitHub's image proxy keep it for 1 hour. Error cards stay on the CDN for 5 minutes.
- A title and a description in the SVG, so screen readers can read the whole card. Text in both themes has a contrast ratio of at least 4.5:1, bars and icons at least 3:1, and a test checks them.
- `docs/card.md`, which explains the options, the caching and the error cards.

### Changed

- `npm run badges` prints the same tier names and progress text as the card.

## [0.2.0] - 2026-12-16

The app reads badge progress from GitHub's GraphQL API. There is no card yet: `npm run badges -- <login>` prints the progress in the terminal.

### Added

- GraphQL client for GitHub. It reports four kinds of errors (not found, rate limited, bad credentials and upstream), stops calling GitHub while fewer than 500 points are left in the hour, and waits as long as GitHub asks after a rate limit.
- Tier rules for Pull Shark, Starstruck, Galaxy Brain and Pair Extraordinaire in `src/badges/rules.ts`, with their source, and progress toward the next tier.
- One query for the counts behind Pull Shark, Starstruck and Galaxy Brain. It reads public data only.
- `npm run badges -- <login>`, which prints a user's progress, and `docs/badges.md`, which explains how each badge is counted.
- `npm run record-fixtures`, which saves real GitHub responses so tests run offline. A test that calls the network fails.
- Decision records in `docs/adr`: why the app uses only GitHub's API, and how it stays within the rate limit.

## [0.1.0] - 2026-12-16

Phase 1: project setup. The app runs on Vercel with a health check, and CI checks every pull request.

### Added

- TypeScript 6.0 in strict mode with Node ESM, ESLint with type-aware rules, Prettier, and Vitest with V8 coverage. `npm run check` runs them all.
- Hono app with `GET /health`, which reports the status and the app version and is never cached. Unknown routes answer with a JSON 404. Unexpected errors answer with a generic JSON 500, and the real error is logged.
- Local dev server (`npm run dev`) that reads `.env` when it exists, and an `.env.example`.
- GitHub Actions CI on Node 24: lint, the format check, the type check and tests with coverage, for every pull request and every push to `main`.
- Contributing guide, bug and feature issue templates, and a pull request template.
- Deployment on Vercel, with the live health check at https://github-achievements-card.vercel.app/health.

[Unreleased]: https://github.com/Talal-88/github-achievements-card/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.6.0...v1.0.0
[0.6.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Talal-88/github-achievements-card/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Talal-88/github-achievements-card/releases/tag/v0.1.0
