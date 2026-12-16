# github-achievements-card

[![CI](https://github.com/Talal-88/github-achievements-card/actions/workflows/ci.yml/badge.svg)](https://github.com/Talal-88/github-achievements-card/actions/workflows/ci.yml)

See how close you are to your next GitHub achievement, then find a real issue you can fix to get there.

> **Status:** early development. The card, the issue finder and the repo responsiveness score arrive in the next releases.

## What it will do

- **Achievements progress card.** An SVG card for your profile README. It shows your progress toward Pull Shark, Starstruck, Galaxy Brain and Pair Extraordinaire, and which one-time badges you have likely earned.
- **"Is this issue still free?" finder.** A page that lists open `good first issue` and `help wanted` issues in your languages that nobody has claimed yet.
- **Repo responsiveness score.** For each issue, how quickly the maintainers reply to outside pull requests and how many of them they merge.

It only reads public data through GitHub's API. It never opens pull requests, writes comments or stars anything for you.

## Run it locally

You need Node.js 24.

```powershell
npm install
npm run dev
```

Then open http://localhost:3000/health. It answers with `"status": "ok"` and the app version.

To see anyone's progress toward Pull Shark, Starstruck and Galaxy Brain from the command line, put a read-only token in `.env` ([.env.example](.env.example) explains how) and run:

```powershell
npm run badges -- octocat
```

[docs/badges.md](docs/badges.md) explains how each badge is counted and how exact the counts are.

## Deployment

The app runs on [Vercel](https://vercel.com) and deploys every push to `main`. Pull requests get their own preview deployment. The live health check is at [github-achievements-card.vercel.app/health](https://github-achievements-card.vercel.app/health).

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup, the checks and the commit style, and the [decision records](docs/adr/README.md) explain the main design choices.

## License

[MIT](LICENSE)

This project is not affiliated with or endorsed by GitHub.
