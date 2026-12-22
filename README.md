# github-achievements-card

[![CI](https://github.com/Talal-88/github-achievements-card/actions/workflows/ci.yml/badge.svg)](https://github.com/Talal-88/github-achievements-card/actions/workflows/ci.yml)

See how close you are to your next GitHub achievement, then find a real issue you can fix to get there.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github-achievements-card.vercel.app/api/card?user=Talal-88&theme=dark">
  <img alt="GitHub achievement progress for Talal-88" src="https://github-achievements-card.vercel.app/api/card?user=Talal-88">
</picture>

> **Status:** the card and the issue finder's API work, with a responsiveness grade for each issue. The finder page arrives in the next release.

## Add the card to your profile

Put this in your profile README and replace `YOUR-USERNAME` in all three places. People who read GitHub in a dark theme see the dark card.

```html
<a href="https://github.com/Talal-88/github-achievements-card">
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="https://github-achievements-card.vercel.app/api/card?user=YOUR-USERNAME&theme=dark"
    />
    <img
      alt="GitHub achievement progress for YOUR-USERNAME"
      src="https://github-achievements-card.vercel.app/api/card?user=YOUR-USERNAME"
    />
  </picture>
</a>
```

The card links to this project, and you can change or remove the link. It updates every few hours. [docs/card.md](docs/card.md) explains the options, the caching and the error cards.

## Features

- **Achievements progress card:** an SVG card for your profile README. It shows your progress toward Pull Shark, Starstruck, Galaxy Brain and Pair Extraordinaire, and whether you likely earned Quickdraw, YOLO and Public Sponsor.
- **"Is this issue still free?" finder:** `GET /api/issues?user=<you>` lists open `good first issue` and `help wanted` issues in your languages that nobody has claimed yet, as JSON. A page for it comes next.
- **Repo responsiveness score:** for each issue, how quickly the maintainers reply to outside pull requests and how many they merge, as a grade. Issues from repositories that rarely merge are hidden. [docs/scoring.md](docs/scoring.md) explains the grades.

It only reads public data through GitHub's API. It never opens pull requests, writes comments or stars anything for you.

## Run it locally

You need Node.js 24 and a read-only GitHub token in `.env` ([.env.example](.env.example) explains how).

```powershell
npm install
npm run dev
```

Then open http://localhost:3000/api/card?user=octocat to see a card. To print the same progress in the terminal, run:

```powershell
npm run badges -- octocat
```

To list free issues in your languages, open http://localhost:3000/api/issues?user=octocat.

[docs/badges.md](docs/badges.md) explains how each badge is counted and how exact the counts are, and [docs/finder.md](docs/finder.md) explains how the finder searches and what it leaves out.

## Deployment

The app runs on [Vercel](https://vercel.com) and deploys every push to `main`. Pull requests get their own preview deployment. The app reads its token from the `GITHUB_TOKEN` environment variable. The live health check is at [github-achievements-card.vercel.app/health](https://github-achievements-card.vercel.app/health).

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup, the checks and the commit style, and the [decision records](docs/adr/README.md) explain the main design choices.

## License

[MIT](LICENSE)

This project is not affiliated with or endorsed by GitHub.
