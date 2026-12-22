# Running your own copy

The shared site at github-achievements-card.vercel.app uses one GitHub token, so everyone shares its rate limit of 5,000 points an hour. Your own copy gets your own limit, and it costs nothing on Vercel's free Hobby plan.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FTalal-88%2Fgithub-achievements-card&env=GITHUB_TOKEN&envDescription=A%20read-only%20fine-grained%20GitHub%20token%20with%20public%20repository%20access.&envLink=https%3A%2F%2Fgithub.com%2FTalal-88%2Fgithub-achievements-card%2Fblob%2Fmain%2Fdocs%2Fself-hosting.md&project-name=github-achievements-card&repository-name=github-achievements-card)

## What you need

- A GitHub account.
- A [Vercel](https://vercel.com) account. Signing in with GitHub is enough.
- A GitHub token that can only read public data, made in the steps below.

## Make the token

1. Open [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new).
2. Give it a name, such as "achievements card", and an expiry date.
3. Under **Repository access**, choose **Public repositories**.
4. Leave every permission as it is, then click **Generate token**.
5. Copy the token. GitHub shows it only once.

The token can't change anything on GitHub. The app never opens pull requests, writes comments or stars repositories.

## Deploy

1. Click **Deploy with Vercel** above.
2. Vercel asks for a name for your copy of the repository. Keep the suggestion or pick your own.
3. When it asks for `GITHUB_TOKEN`, paste the token.
4. Click **Deploy** and wait about a minute.
5. Open your new address, such as `https://your-project.vercel.app/health`. It should show `{"status":"ok"}` and the version.

Your start page makes README snippets with your own address, so the cards in them come from your copy.

## Change the token later

When the token expires or you make a new one:

1. In Vercel, open your project, then **Settings** and **Environment Variables**.
2. Edit `GITHUB_TOKEN` and paste the new token.
3. Open **Deployments**, then click **Redeploy** on the latest one. Vercel only reads a changed variable after a redeploy.

If the token is missing or rejected, cards say "GitHub could not be reached" and the server logs the reason. Vercel shows those logs under **Logs** in your project.

## Get updates

Your copy is a separate repository, so it doesn't change when this one does. To take new versions, open your repository on GitHub and click **Sync fork** if GitHub offers it, or pull from this repository with git. Vercel deploys every push to your `main` branch.

## How much it can serve

[ADR 0002](adr/0002-stay-within-the-graphql-rate-limit.md) explains the costs. In short, a card costs 1 point and a list of issues up to about 9, and Vercel's CDN serves repeat requests without asking GitHub.
