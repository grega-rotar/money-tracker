# Money Tracker v1

Status: planned

PRD: [`tasks/prd-money-tracker-v1.md`](../../../tasks/prd-money-tracker-v1.md)

## Purpose

A personal money tracker that runs on Android first, then iOS and web, from one codebase. It collects transactions from manual entry, Revolut CSV statements and automatic open-banking sync. It categorises them, converts them to one base currency, and shows budgets, a monthly summary and recurring payments.

## Scope

- Email + password accounts via Better Auth, with required email verification and password reset by email (own SMTP). Every record is scoped to its user. English only.
- Accounts with a currency and opening balance. Manual transactions.
- Transaction list with month, account, category and text filters and cursor pagination.
- Default and custom categories. Merchant rules (user rules before built-in, longest match wins).
- Revolut CSV import (completed rows only, fee folded into the amount, deduplicated).
- Bank connection through a `BankProvider` interface (Enable Banking first). Sync every 6 hours plus manual refresh.
- ECB FX rates daily. Totals in the base currency.
- Monthly budgets per category (`ok` below 85%, `warning` up to 100%, `over` above).
- Home summary: income, spent, net, category chart, 6-month trend.
- Recurring detection (3+ consecutive months, ±3 days, ±10% amount).
- Transfers between own accounts are excluded from totals.
- CSV export and account deletion.

## Stack

- `apps/mobile`: Expo + Expo Router (Android, iOS, web)
- `apps/api`: Node.js 22 (Hono) + PostgreSQL 17 (Drizzle), node-cron jobs `0 */6 * * *` (sync) and `30 16 * * *` (FX)
- `deploy/`: Docker Compose (Caddy + API + PostgreSQL) on your own server (`rovia.net`). No backups in v1
- `packages/core`: shared pure TypeScript (money, FX, CSV parser, categorisation, recurring detection)

## Data model

All money is stored as integer minor units plus an ISO-4217 currency code.

| Table | Key columns |
|---|---|
| users, sessions, auth_accounts, verifications, rate_limits | Better Auth tables (renamed via `modelName`). `users` has the extra field `base_currency` |
| accounts | id, user_id, name, currency, opening_balance_minor, bank_connection_id? |
| transactions | id, user_id, account_id, date, amount_minor, currency, description, search_text, category_id?, category_source, source (manual/csv/bank), is_transfer, transfer_pair_id?, dedupe_key, note |
| categories | id, user_id, name, icon, color |
| merchant_rules | id, user_id (null = built-in), pattern, category_id |
| budgets | id, user_id, category_id, amount_minor, from_month |
| fx_rates | date, currency, rate_per_eur |
| bank_connections | id, user_id, provider, institution_id, status, state, session_enc, valid_until, last_synced_at |
| imports | id, user_id, account_id, filename, imported, duplicates, skipped, created_at |
| recurring_series | id, user_id, merchant, amount_minor, day_of_month, next_expected, ignored |

## Routes

All routes are served under `https://rovia.net/api`.


- Auth (Better Auth, under `/api/auth`): `POST /auth/sign-up/email`, `/auth/sign-in/email`, `/auth/sign-out`, `/auth/delete-user`, `GET /auth/verify-email`, `POST /auth/send-verification-email`, `/auth/request-password-reset`, `/auth/reset-password`
- Me: `GET /me`, `PATCH /me`
- Accounts: `GET|POST /accounts`, `PATCH|DELETE /accounts/:id`
- Transactions: `GET|POST /transactions`, `PATCH|DELETE /transactions/:id`, `POST /transactions/:id/mark-transfer`
- Categories: `GET|POST /categories`, `PATCH|DELETE /categories/:id`
- Import: `POST /imports/revolut-csv`
- Banks: `GET /institutions`, `POST /bank/connections`, `GET /bank/callback`, `GET /bank/connections`, `POST /bank/connections/:id/sync`, `DELETE /bank/connections/:id`
- Budgets: `GET|PUT /budgets`
- Summary: `GET /summary`
- Recurring: `GET /recurring`, `PATCH /recurring/:id`
- Export: `GET /export.csv`
- Health: `GET /health`

## Key decisions

- Wrong-user record access returns 404, not 403, so the API doesn't reveal which records exist.
- Bank access is read-only, and provider secrets live only in the server's `deploy/.env`.
- The open-banking provider sits behind an interface, so it can be swapped.
- Self-hosted: no Cloudflare and no managed services. Caddy serves web and API on one domain: `https://rovia.net` and `https://rovia.net/api`.
- Assumption to confirm: open sign-up (PRD §11).
