# Money Tracker

Personal money tracker: Android first, then iOS and web from one codebase. The full spec is `tasks/prd-money-tracker-v1.md`; read it before working on any story. `specs/features/core/money-tracker-v1.md` is the short summary.

## Current phase: hosting allowed on the production server

The user authorised hosting on 2026-12-01. Deploying to the Hetzner server `moneytracker-prod` (root@157.90.229.221) with `deploy/compose.yml` is allowed. Do not touch `rovia.net` DNS or any other server without asking. Build and test locally first; never seed test users or data on production.

## Stack (fixed, do not change without asking)

- `apps/mobile`: Expo + Expo Router, TypeScript (Android, iOS, web)
- `apps/api`: Node.js + Hono, PostgreSQL 17 via Drizzle ORM, Better Auth, node-cron
- `packages/core`: shared pure TypeScript (money, FX, CSV parser, categorisation, recurring detection)
- `deploy/`: Docker Compose files (`compose.dev.yml` for local Postgres + Mailpit)
- npm workspaces. No Laravel, no Cloudflare.

## Build order

One user story per session, in this order:

US-001 → 002 → 018 → 003 → 004 → 005 → 006 → 007 → 008 → 016 → 014 → 009 → 013 → 012 → 015 → 010 → 011 → 017

## Rules for every story

- Implement only the story you were asked for. Follow the PRD exactly: table names, routes, error codes, UI copy and numbers. If the PRD is wrong or impossible, stop and say so instead of improvising.
- Write the tests from the story's Verification block first, then the code.
- Test data comes only from the dev seed and fixtures in PRD section 12.
- No real external services. Use Mailpit for email, the mock bank provider, and a fixed FX rate of 1 EUR = 1.15 USD in tests. Never commit secrets; `.env` stays git-ignored.
- Done means every acceptance criterion is proven. Show test output, and drive `[browser]` criteria with dev-browser against the web build. `npm run test`, `npm run types` and `npm run lint` must all pass.
- Report each criterion as PASS or FAIL with evidence, never "looks good".
- Work on a branch named after the story (for example `us-001-scaffold`), commit, push and open a pull request. Never merge it.
- Exception, full-build run: when asked to build all stories in one run, use the single branch `v1-build` instead, with one commit per story (message `US-00X: <title>`), pushed after each story, and one draft pull request `v1-build → main`. Never merge it.
- Track progress in `tasks/progress.md`: one line per story with status (DONE, BLOCKED, NOT STARTED), the commit hash, and any criterion reported NOT RUN or FAIL with the reason. A new session resumes from the first story that isn't DONE.
- `[android]` (Maestro) criteria need an Android emulator. If none is available, report them as NOT RUN with the reason; don't fake them.

## Commands (created in US-001)

- `npm run test`: all workspaces (API tests need Docker for Testcontainers)
- `npm run types`, `npm run lint`
- `npm run web`: Expo web build at http://localhost:8081
- `npm run seed:dev -- --reset`: reset and seed the local dev database
- `docker compose -f deploy/compose.dev.yml up -d`: local Postgres + Mailpit (UI at http://localhost:8025)
