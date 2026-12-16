# 0001. Use only GitHub's API, never scrape

Date: 2026-12-16
Status: Accepted

## Context

The card shows how close someone is to their next GitHub achievement. GitHub shows the badges a person has earned on the achievements tab of their profile, but it has no API for achievements and does not publish how much each tier needs.

GitHub's [Acceptable Use Policies](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) define scraping as extracting information through an automated process, such as a bot or web crawler. They say that collecting information through the API is not scraping. The API terms in GitHub's Terms of Service cover that instead. The policies allow information from GitHub to be used for research and archiving, however it was collected, and a public progress card is neither. Pages built for people also change without notice, so code that parses them breaks quietly.

## Options

1. Scrape each profile's achievements tab. It would show exactly which badges and tiers GitHub awarded. But the policies do not cover scraping for a public card, and the HTML can change at any time.
2. Ask people to sign in with GitHub. There is still no achievements API, and it adds accounts and stored tokens to a tool that needs neither.
3. Count the activity each badge rewards through the GraphQL API, with a read-only token, and compare the counts with tier numbers kept in one file.

## Decision

Use option 3. All data comes from GitHub's GraphQL API, read with a fine-grained token that can only read public repositories. Every query asks only for public data, even if a token could read more: repositories are filtered with `privacy: PUBLIC`, and searches include `is:public`. The tier counts come from a [community list](https://github.com/Schweinepriester/github-profile-achievements). They live in `src/badges/rules.ts`, together with that link.

## Consequences

- The card shows progress worked out from public activity, not the badges GitHub awarded, and the two can differ. [docs/badges.md](../badges.md) says how exact each count is.
- When GitHub changes a tier, someone has to update `src/badges/rules.ts` by hand.
- There is no HTML parsing that can break, and tests run against recorded API responses.
- A leaked token can only read public data.
- Nothing is stored except the CDN's copy of each response, for a few hours. Data from GitHub is never used for spam, unsolicited email or selling personal information. The policies forbid those uses however the data was collected.
