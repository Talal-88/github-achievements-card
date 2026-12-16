# Contributing

Thanks for helping! Issues labeled [`good first issue`](https://github.com/Talal-88/github-achievements-card/labels/good%20first%20issue) are a good place to start. Comment on an issue before you start, so two people don't work on the same thing.

## Set up

You need Node.js 24 and npm.

```powershell
git clone https://github.com/Talal-88/github-achievements-card.git
cd github-achievements-card
npm install
Copy-Item .env.example .env
npm run dev
```

On macOS or Linux, use `cp .env.example .env` instead of `Copy-Item`. Then open http://localhost:3000/health.

## Checks

`npm run check` runs ESLint, the Prettier check, the type check and the tests. It must pass before you open a pull request, and CI runs the same steps.

- `npm run format` fixes formatting.
- `npm run coverage` shows test coverage.
- Tests must not call the network. Code that talks to GitHub takes `fetch` as a parameter and tests pass a fake one (see `test/helpers/fetch.ts`). A real network call fails the test. Recorded GitHub responses go in `test/fixtures`.
- The card's look is checked against SVG snapshots in `test/__snapshots__`. If you change it on purpose, run `npx vitest run -u`, open the changed `.svg` files in a browser to check them, and commit them with your change.

## Test fixtures

The tests run against real GitHub responses saved in `test/fixtures`, so they need no token. To record them again, put your own token in `.env` and run:

```powershell
npm run record-fixtures -- <your-github-login>
```

The script prints what each query cost. Check the diff before you commit: fixtures must hold only public data about your own account. Replace anyone else's login, and never commit a token.

## Badge rules

GitHub does not publish how many merged pull requests, stars or answers each achievement tier needs. The app takes the counts from a [community list](https://github.com/Schweinepriester/github-profile-achievements) and keeps them in one file, `src/badges/rules.ts`. If GitHub awards a tier at a different count, a pull request that updates that file is welcome.

## Branches, commits and pull requests

- Branch from `main` and name the branch after the change: `feat/...`, `fix/...` or `docs/...`.
- Write [conventional commits](https://www.conventionalcommits.org/) in the imperative mood, such as `feat(card): add a dark theme` or `fix(finder): skip archived repos`. Each commit should be a working change together with its tests.
- Open one pull request per change. Say what it changes and why, and add `Closes #N` when it fixes an issue.

## Ground rules

- Never commit `.env` or a token.
- The tool only reads public data. It never opens pull requests, writes comments or stars repos for anyone, so changes that add any of that won't be merged.
- Be kind and assume good intent.
