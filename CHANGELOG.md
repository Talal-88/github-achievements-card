# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-16

Phase 1: project setup. The app runs on Vercel with a health check, and CI checks every pull request.

### Added

- TypeScript 6.0 in strict mode with Node ESM, ESLint with type-aware rules, Prettier, and Vitest with V8 coverage. `npm run check` runs them all.
- Hono app with `GET /health`, which reports the status and the app version and is never cached. Unknown routes answer with a JSON 404. Unexpected errors answer with a generic JSON 500, and the real error is logged.
- Local dev server (`npm run dev`) that reads `.env` when it exists, and an `.env.example`.
- GitHub Actions CI on Node 24: lint, the format check, the type check and tests with coverage, for every pull request and every push to `main`.
- Contributing guide, bug and feature issue templates, and a pull request template.
- Deployment on Vercel, with the live health check at https://github-achievements-card.vercel.app/health.

[Unreleased]: https://github.com/Talal-88/github-achievements-card/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Talal-88/github-achievements-card/releases/tag/v0.1.0
