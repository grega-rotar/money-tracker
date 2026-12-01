# PRD: Money Tracker v1

Status: planned · Author date: 2026-12-01

## 1. Introduction

Money Tracker is a personal finance app. You record every account you hold (Revolut EUR, Revolut USD, cash and so on), see every transaction in one list, and learn where the money goes each month. It ships first on **Android**. The same codebase must build for **iOS** and **web** without a rewrite.

Transactions come in three ways:

1. **Typed by hand.** Cash spending, or accounts that have no bank connection.
2. **Imported from a Revolut CSV statement.** Works today with no third-party contract.
3. **Synced automatically from the bank** through a licensed open-banking (PSD2) provider. Revolut's own API covers business accounts only, so personal accounts have to go through an aggregator.

On top of the transactions the app provides:

- categories that are assigned automatically
- monthly budgets per category
- amounts in several currencies, converted into one base currency
- a monthly summary with charts
- detection of recurring payments such as subscriptions

### Clarifying answers used for this PRD

| Question | Answer | Source |
|---|---|---|
| Scope | Everything (manual tracking, CSV import, bank sync, budgets, multi-currency, charts, recurring) | user |
| Revolut ingestion | CSV import **and** automatic sync, both in v1 | user ("all things") |
| v1 features | Transaction list and filters, categories, budgets, multi-currency, summary charts, recurring detection | user ("all things") |
| Auth | [Better Auth](https://www.better-auth.com) library (email + password), not hand-written auth | user |
| Language | English only | user |
| Backups | None in v1 | user |
| Email | Own SMTP server available: email verification and password reset are in v1 | user |
| Users | **Assumed:** open sign-up, each user sees only their own data. No shared or family accounts | assumption, see Open Questions |
| Stack | Expo (React Native) app + Node.js API + PostgreSQL, **self-hosted on your own server** with Docker Compose. No Cloudflare, no Laravel | user |

## 2. Goals

- One app binary per platform (Android, then iOS and web) built from one TypeScript codebase.
- A Revolut user goes from install to seeing last month's categorised spending in **under 5 minutes**, through CSV import or bank connection.
- At least 80% of imported or synced transactions get a category automatically, so the user doesn't have to sort them.
- Every amount is shown both in its original currency and in the user's base currency.
- Users never see each other's data. Every API query is scoped to the signed-in user.
- Bank credentials never touch the app. Provider secrets live only on the server.

## 3. Glossary

| Term | Meaning |
|---|---|
| Minor units | Money stored as an integer count of the currency's smallest unit (cents). `€42.50` is stored as `4250`. Never floats. |
| Base currency | The currency the user wants totals in (default `EUR`). |
| Transfer | A movement between two of the user's own accounts, for example a Revolut EUR→USD exchange. It counts as neither spending nor income. |
| Open-banking provider | A PSD2-licensed company (default: Enable Banking) that sends the user to Revolut's login and then returns their transactions to our server. |
| Consent | The bank's permission for us to read the account. It expires after at most 180 days and must then be renewed. |
| Merchant rule | "Transactions whose description contains X get category Y." |

## 4. Architecture summary (for reading the stories)

```
apps/mobile      Expo SDK app (Android, iOS, web via react-native-web), Expo Router, TypeScript
apps/api         Node.js 22 API (Hono on @hono/node-server), PostgreSQL 17 via Drizzle ORM,
                 scheduled jobs with node-cron inside the API process
deploy/          compose.yml (caddy + api + postgres), Caddyfile
packages/core    Pure TypeScript shared by both: money math, FX conversion, Revolut CSV parser,
                 dedupe keys, categorisation rules, recurring detection, shared API types (zod)
```

- The API serves everything under `/api`. Routes in this PRD are written without that prefix (`/transactions` means `https://rovia.net/api/transactions`).
- Auth is **Better Auth** (`better-auth` with its Drizzle adapter), mounted at `/api/auth/*`. The web build uses Better Auth's `HttpOnly; Secure; SameSite=Lax` session cookie. The native apps use the `@better-auth/expo` plugin, which keeps the session in `expo-secure-store` and sends it on every request. Every API route except `/health`, `/auth/*` and `/bank/callback` requires a valid Better Auth session.
- Every table holding user data has a `user_id` column. All reads and writes go through a repository layer that takes `userId` as its first argument. No route queries the database directly.
- Amounts are `INTEGER` minor units plus a `currency` `TEXT` ISO-4217 code.

## 5. User Stories

### Verification layer tags used in this PRD

The writing-prds skill assumes a Laravel stack. This project is TypeScript end to end, so the tags map as follows:

| Tag | Layer | Tool | Location |
|---|---|---|---|
| `[unit]` | Pure logic | Vitest | `packages/core/**/*.test.ts` |
| `[api]` | HTTP behaviour, validation, user scoping, database writes, scheduled jobs (replaces `[feature]`) | Vitest calling the Hono app with `app.request()`, against a real PostgreSQL 17 started by Testcontainers (one fresh database per test file) | `apps/api/test/**/*.test.ts` |
| `[component]` | Screen and component rendering and interaction (replaces `[vitest]`) | Jest + React Native Testing Library | `apps/mobile/**/*.test.tsx` |
| `[browser]` | Real click paths on the web build | dev-browser against `npm run web` (http://localhost:8081) | n/a |
| `[android]` | Things that only native can prove (secure storage, deep-link return from the bank) | Maestro flow on an Android emulator | `apps/mobile/e2e/*.yaml` |

Most criteria are `[unit]`, `[api]` or `[component]`. `[browser]` and `[android]` cover only the real click paths.

All concrete numbers below refer to the **dev seed** in §12 (user `ana@example.test`, November 2026), unless the criterion sets up its own data.

---

### US-001: Monorepo scaffold and quality gates
**Description:** As a developer, I want the three workspaces and their test commands in place so that every later story has a regression net.

**Acceptance Criteria:**
- [api] `GET /health` returns `200` with body `{"ok":true,"db":"up"}`. With the database stopped it returns `503` and `{"ok":false,"db":"down"}`.
- [api] Running the Drizzle migrations on an empty local database creates exactly these tables: `users`, `sessions`, `auth_accounts`, `verifications`, `rate_limits` (the five Better Auth tables, renamed through its `modelName` options so they don't clash with money `accounts`), `accounts`, `transactions`, `categories`, `merchant_rules`, `budgets`, `fx_rates`, `bank_connections`, `imports`, `recurring_series`.
- [component] The app root renders the `Log in` screen (text `Log in to Money Tracker`) when no session token is stored.
- [unit] `packages/core` exports `formatMoney(4250, "EUR", "en-IE")` → `"€42.50"`, `formatMoney(-12999, "USD", "en-IE")` → `"-US$129.99"`, and `formatMoney(0, "EUR", "en-IE")` → `"€0.00"`.
- From `deploy/`, `docker compose up -d` on a clean machine starts the `caddy`, `api` and `db` containers. `curl -k https://localhost/api/health` returns `200`, and `curl -k https://localhost/` returns the web app's `index.html`.
- From the repo root, `npm run test`, `npm run types` and `npm run lint` each exit with code 0.
- A GitHub Actions workflow `.github/workflows/ci.yml` runs those three commands on every push and pull request.

**Verification:**
- New tests: `apps/api/test/health.test.ts`, `apps/api/test/migrations.test.ts`, `packages/core/src/money.test.ts`, `apps/mobile/app/_layout.test.tsx`
- Regression risk: none (greenfield).

---

### US-002: Sign up, log in, log out (Better Auth)
**Description:** As a new user, I want to create an account with email and password so that my data is private and available on every device.

Auth is not hand-written. It uses Better Auth with: `emailAndPassword: { enabled: true, minPasswordLength: 10, requireEmailVerification: true }` (emails themselves are US-018), session `expiresIn` 30 days with `updateAge` 1 day (sliding), `rateLimit` stored in the database, the `expo()` server plugin, `trustedOrigins: ["https://rovia.net", "moneytracker://"]`, and a `baseCurrency` additional user field (default `EUR`). Error responses are asserted against Better Auth's exported error-code constants, not hard-coded strings, so a library upgrade can't silently break the tests.

**Acceptance Criteria:**
- [api] `POST /auth/sign-up/email` with `{email:"ana@example.test", password:"correct-horse-9", name:"Ana"}` returns `200` **without** a session (email not verified yet). One `users` row with `emailVerified = false` and one `auth_accounts` row exist, and `auth_accounts.password` is a hash that does not contain `correct-horse-9`.
- [api] Signing up again with `ana@example.test` returns an error whose `code` is Better Auth's user-already-exists code. The `users` count stays at 1.
- [api] Signing up with `password:"short"` returns code `PASSWORD_TOO_SHORT` and creates no user.
- [api] Signing up with `email:"not-an-email"` returns code `INVALID_EMAIL` and creates no user.
- [api] `POST /auth/sign-in/email` with a wrong password returns `401` and code `INVALID_EMAIL_OR_PASSWORD`. An unknown email returns the same status and code, so the API never reveals which emails exist.
- [api] `POST /auth/sign-in/email` for a user whose email is not verified returns `403` with code `EMAIL_NOT_VERIFIED` and creates no session.
- [api] Rate limit: the 6th `POST /auth/sign-in/email` from one IP within 15 minutes returns `429` (custom rule `"/sign-in/email": { window: 900, max: 5 }`). The limit survives an API restart because it is stored in `rate_limits`.
- [api] `POST /auth/sign-out` deletes the `sessions` row. `GET /me` with the same session afterwards returns `401`.
- [api] `GET /me` with a valid session returns `{email:"ana@example.test", baseCurrency:"EUR"}` and contains no password field.
- [api] A sign-in request with header `Origin: https://evil.example` is rejected by Better Auth's origin check and creates no session.
- [api] Right after sign-up, the user has the 11 default categories (created in Better Auth's `databaseHooks.user.create.after`).
- [component] Submitting the Sign up form with an empty email shows the inline error `Enter a valid email address` and makes no network request. The app maps Better Auth codes to these messages: `PASSWORD_TOO_SHORT` → `Password must be at least 10 characters`, `INVALID_EMAIL_OR_PASSWORD` → `Wrong email or password`, user-already-exists → `Email already registered`, `429` → `Too many attempts. Try again in 15 minutes.`
- [browser] On http://localhost:8081, signing up as `new@example.test` / `correct-horse-9` shows the screen `Check your email` with the text `We sent a link to new@example.test`. Opening the link from the email in Mailpit (http://localhost:8025) lands on the Home tab, which shows the heading `November 2026` (the current month) and the empty state `No transactions yet`. The console logs zero errors. The session cookie is set with the `HttpOnly` flag.
- [android] After logging in and force-stopping the app, relaunching opens the Home tab directly, not the Log in screen, because the session persisted in secure storage through the Expo plugin.

**Verification:**
- New tests: `apps/api/test/auth.test.ts`, `apps/mobile/app/(auth)/signup.test.tsx`, `apps/mobile/e2e/login-persists.yaml`
- dev-browser flow: open `/signup` → fill `new@example.test` / `correct-horse-9` → submit → assert `Check your email` → open the newest Mailpit message → follow the link → assert Home heading and empty state
- Regression risk: every authenticated route depends on the session middleware (`auth.api.getSession`).

---

### US-003: Per-user data isolation
**Description:** As a user, I want a guarantee that no one else can read or change my money data.

**Acceptance Criteria:**
- [api] Logged in as `ana@example.test`, `GET /transactions?month=2026-11` returns exactly 20 transactions, and none of them has the description `Mercator` with amount `-9900` (that one belongs to `bor@example.test`).
- [api] Logged in as Ana, `GET`, `PATCH` and `DELETE` on `/transactions/{id}` for any of Bor's transaction ids return `404` (not `403`), and Bor's row is unchanged in the database.
- [api] Logged in as Ana, `GET`, `PATCH` and `DELETE` on `/accounts/{id}` for Bor's account return `404`.
- [api] Logged in as Ana, `POST /transactions` with Bor's `accountId` returns `404` and creates no row.
- [api] Each of the routes `/accounts`, `/transactions`, `/categories`, `/budgets`, `/summary`, `/recurring`, `/bank/connections` and `/export.csv` returns only Ana's records when Ana is logged in. This is one parameterised test that iterates the list.
- [api] Every route except `/health`, `/auth/*` and `/bank/callback` returns `401` without a token.

**Verification:**
- New tests: `apps/api/test/isolation.test.ts`
- Regression risk: any new route added later must be added to the isolation test's route list. The test fails if it finds a registered route that isn't on the list.

---

### US-004: Accounts
**Description:** As a user, I want to create accounts (for example "Revolut EUR", "Cash") with a currency and an opening balance so that the balances match reality.

**Acceptance Criteria:**
- [api] `POST /accounts` with `{name:"Cash", currency:"EUR", openingBalance:10000}` returns `201`. The row stores `opening_balance_minor = 10000`.
- [api] `POST /accounts` with `currency:"XYZ"` returns `422` and `{"error":"Unknown currency"}`.
- [api] `POST /accounts` with `name:""` returns `422` and `{"error":"Name is required"}`. A name of 61 characters returns `422` and `{"error":"Name must be at most 60 characters"}`.
- [api] With the seed data, `GET /accounts` returns `Cash` with `balance: 8800` (`€100.00` opening − `€12.00`) and `Revolut USD` with `balance: 10001` (`+230.00 − 129.99`).
- [api] `DELETE /accounts/{id}` on an account that has transactions returns `409` and `{"error":"Account has 1 transaction. Delete or move them first."}`.
- [component] The Accounts tab lists `Revolut EUR`, `Revolut USD` and `Cash` in that order (sorted by name), each showing its balance in its own currency.
- [browser] Adding account `Savings` (EUR, opening `250.00`) through the Add account form adds a row `Savings €250.00` to the Accounts tab and shows the toast `Account added`. The console logs zero errors.

**Verification:**
- New tests: `apps/api/test/accounts.test.ts`, `apps/mobile/app/(tabs)/accounts.test.tsx`
- dev-browser flow: Accounts tab → `Add account` → fill → save → assert row and toast
- Regression risk: balance calculation is reused by the summary (US-013).

---

### US-005: Add, edit and delete a transaction by hand
**Description:** As a user, I want to record cash spending and fix wrong transactions.

**Acceptance Criteria:**
- [api] `POST /transactions` with `{accountId:<Cash>, date:"2026-11-22", amount:-450, description:"Coffee", categoryId:<Eating out>}` returns `201`. The row stores `amount_minor = -450`, `currency = "EUR"` (inherited from the account) and `source = "manual"`.
- [api] `POST /transactions` with `amount:0` returns `422` and `{"error":"Amount cannot be zero"}`.
- [api] `POST /transactions` with `date:"2026-13-01"` returns `422` and `{"error":"Enter a valid date"}`.
- [api] `POST /transactions` with a 201-character description returns `422` and `{"error":"Description must be at most 200 characters"}`.
- [api] `PATCH /transactions/{id}` with `{amount:-500}` on a `source = "bank"` transaction returns `422` and `{"error":"Bank transactions can only change category and note"}`. Changing `categoryId` or `note` on it returns `200`.
- [api] `DELETE /transactions/{id}` on a manual transaction returns `204`. On a bank transaction it returns `422` and `{"error":"Bank transactions cannot be deleted"}`.
- [component] The amount field accepts `12,50` and `12.50` and both submit `-1250` when the Expense toggle is on. The Expense toggle is on by default.
- [browser] Adding `Coffee`, `4.50`, Cash, Eating out on 2026-11-22 makes the Transactions list (month November 2026) show 21 rows instead of 20, with `Coffee −€4.50` at the top of the `22 Nov` group.
- [browser] Reloading the page after that save still shows `Coffee −€4.50` (round-trip).

**Verification:**
- New tests: `apps/api/test/transactions.test.ts`, `apps/mobile/components/TransactionForm.test.tsx`
- dev-browser flow: Transactions tab → `+` → fill → save → assert 21 rows → reload → assert row still present
- Regression risk: account balances (US-004), summary totals (US-013).

---

### US-006: Transaction list with search, filters and pagination
**Description:** As a user, I want to find transactions quickly by month, account, category or text.

**Acceptance Criteria:**
- [api] `GET /transactions?month=2026-11` returns 20 items, newest first, grouped by `date` descending.
- [api] `GET /transactions?month=2026-11&category=<Groceries>` returns **6** (not 20).
- [api] `GET /transactions?month=2026-11&account=<Revolut USD>` returns **2** (not 20).
- [api] `GET /transactions?month=2026-11&q=MERCATOR` returns **3**. The search ignores case.
- [api] `GET /transactions?month=2026-11&q=zelo dolgim` returns **1** (the long-name merchant).
- [api] `GET /transactions?month=2026-11&q=zzzz` returns **0** with `200`.
- [api] `GET /transactions?month=2026-11&category=not-a-uuid` returns `422` and `{"error":"Unknown category"}`.
- [api] With 120 transactions in one month, the first page returns 50 items and a `nextCursor`. Following the cursor returns items 51–100, then 101–120 with `nextCursor: null`. No item appears twice.
- [component] A transaction row whose description is 80 characters long truncates to one line with an ellipsis, and the amount stays fully visible.
- [component] A transfer row shows the label `Transfer` instead of a category and its amount in grey.
- [browser] Selecting the category filter `Groceries` reduces the November list from 20 rows to 6, and every visible row shows `Groceries`. Clearing the filter restores 20.
- [browser] Searching `zzzz` shows the empty state `No transactions match "zzzz"` with a `Clear search` button. Clicking it restores 20 rows.
- [browser] On web, applying `Groceries` sets `?category=` in the URL. Refreshing the page keeps the filter and shows 6 rows.

**Verification:**
- New tests: `apps/api/test/transactions-list.test.ts`, `apps/mobile/components/TransactionRow.test.tsx`
- dev-browser flow: Transactions tab → filter Groceries (6) → clear (20) → search `zzzz` (empty state) → clear
- Regression risk: list performance with large imports. The 120-row pagination test guards cursor logic.

---

### US-007: Categories
**Description:** As a user, I want sensible default categories and the ability to add my own.

**Acceptance Criteria:**
- [api] Right after sign-up, `GET /categories` returns exactly these 11 defaults: `Groceries, Eating out, Transport, Housing, Subscriptions, Shopping, Health, Entertainment, Travel, Income, Other`.
- [api] `POST /categories` with `{name:"Pets", icon:"paw", color:"#8E6C3A"}` returns `201`. A second `POST` named `pets` returns `409` and `{"error":"Category already exists"}` (the check ignores case).
- [api] `DELETE /categories/{Groceries}` with 6 transactions in it sets those 6 transactions' `category_id` to `NULL`, so they show as `Uncategorised`. It also deletes merchant rules pointing at Groceries and the Groceries budget.
- [component] A transaction with `categoryId = null` shows `Uncategorised` with the grey dot icon.
- [browser] Changing the `Starbucks` transaction's category to `Pets` in the edit sheet shows `Pets` on that row after the sheet closes and after a reload.

**Verification:**
- New tests: `apps/api/test/categories.test.ts`
- Regression risk: summary breakdown (US-013) and budgets (US-012) reference categories.

---

### US-008: Automatic categorisation (merchant rules)
**Description:** As a user, I want imported transactions to get a category automatically, and I want the app to learn when I correct one.

**Acceptance Criteria:**
- [unit] `normaliseMerchant("MERCATOR 1234 LJUBLJANA  ")` → `"mercator ljubljana"`. It lowercases, removes digit runs of 4 or more, collapses whitespace and trims.
- [unit] With built-in rules `bolt → Transport` and `bolt food → Eating out`, `categorise("Bolt Food Ljubljana")` returns `Eating out`, because the longest match wins.
- [unit] User rules beat built-in rules: with user rule `lidl → Other` and built-in `lidl → Groceries`, `categorise("Lidl")` returns `Other`.
- [unit] `categorise("Unknown Shop d.o.o.")` returns `null`.
- [api] Built-in rules cover at least: `mercator, spar, lidl, hofer, tuš, eurospin → Groceries`; `netflix, spotify, youtube premium, disney plus, apple.com/bill → Subscriptions`; `omv, petrol, mol, uber, bolt → Transport`; `bolt food, wolt, glovo, starbucks, mcdonald → Eating out`.
- [api] `PATCH /transactions/{id}` with `{categoryId:<Shopping>, applyToMerchant:true}` on the `Amazon` transaction creates the user rule `amazon → Shopping`. Every other **uncategorised** `Amazon` transaction of that user gets Shopping. Transactions the user already categorised by hand are not changed.
- [api] Manually categorised transactions (`category_source = "user"`) are never re-categorised by later rules.
- [component] When the user changes a category, the edit sheet shows the checkbox `Always categorise "Amazon" as Shopping`, ticked by default.

**Verification:**
- New tests: `packages/core/src/categorise.test.ts`, `apps/api/test/merchant-rules.test.ts`
- Regression risk: CSV import (US-009) and bank sync (US-011) both call `categorise`.

---

### US-009: Revolut CSV import
**Description:** As a Revolut user, I want to upload the CSV statement from the Revolut app so that I get my history without connecting the bank.

Revolut's export header (2026 format):
`Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance`

**Acceptance Criteria:**
- [unit] `parseRevolutCsv(fixture revolut-2026-11.csv)` returns 8 rows. Each row has `type`, `completedDate`, `description`, `amountMinor`, `feeMinor`, `currency` and `state`.
- [unit] A row with `Amount -50.00` and `Fee 1.00` produces `amountMinor = -5100` (the fee is added to the outflow).
- [unit] A CSV missing the `Currency` column throws `RevolutCsvError("Missing column: Currency")`.
- [unit] Rows with `State` `PENDING` or `REVERTED` are skipped. Rows of `Type` `EXCHANGE` get `isTransfer = true`.
- [unit] `dedupeKey(row)` is `sha256(accountId|completedDate|amountMinor|normalisedDescription|n)`, where `n` is the occurrence index among identical rows in the same file. Two genuine identical coffees on the same day therefore both import.
- [api] `POST /imports/revolut-csv` (multipart, field `file`, target `accountId` = Ana's Revolut EUR) with the fixture returns `{"imported":6,"duplicates":0,"skipped":2}`, and 6 rows with `source = "csv"` exist.
- [api] Uploading the same file again returns `{"imported":0,"duplicates":6,"skipped":2}`, and the row count is unchanged.
- [api] Imported `Mercator` and `Spar` rows get category Groceries and `Netflix` gets Subscriptions, through the US-008 rules.
- [api] A row whose `Currency` (`USD`) differs from the target account's currency (`EUR`) causes `422` and `{"error":"File contains USD rows but account Revolut EUR is EUR. Pick the matching account or split the file."}`. Nothing is imported (all or nothing).
- [api] A file over 5 MB returns `413` and `{"error":"File is larger than 5 MB"}`.
- [component] The Import screen explains in one line where the file comes from: `Revolut app → Account → Statement → Excel/CSV`.
- [browser] Uploading the fixture on web shows the result card `6 imported · 0 duplicates · 2 skipped (pending or reverted)`. The Transactions list for Revolut EUR grows by 6.

**Verification:**
- New tests: `packages/core/src/revolut-csv.test.ts`, `apps/api/test/import-csv.test.ts`
- Fixture: `packages/core/fixtures/revolut-2026-11.csv` (contents in §12)
- dev-browser flow: Settings → `Import Revolut CSV` → choose account Revolut EUR → upload fixture → assert result card
- Regression risk: dedupe against bank sync (US-011) uses the same key.

---

### US-010: Connect a bank (Revolut via open banking)
**Description:** As a user, I want to connect my Revolut account once and have transactions appear on their own.

**Acceptance Criteria:**
- [api] `GET /institutions?country=SI` proxies the provider's bank list and returns an item `{id, name:"Revolut", logo}`. Tests use the mock provider.
- [api] `POST /bank/connections` with `{institutionId:<Revolut>}` returns `200` and `{authUrl}` pointing at the provider. It stores a `bank_connections` row with `status = "pending"` and a random 32-byte `state`.
- [api] `GET /bank/callback?code=ok-code&state=<state>` exchanges the code, sets `status = "active"` and `valid_until` to the date the provider reports (≤ 180 days), and creates one `accounts` row per returned bank account. With the mock, that is `Revolut EUR (bank)` and `Revolut USD (bank)`. It then redirects to `moneytracker://bank/connected` on native or `/settings/banks?connected=1` on web.
- [api] A callback with an unknown or reused `state` returns `400` and creates nothing.
- [api] A callback with `error=access_denied` sets `status = "failed"` and redirects with `?error=cancelled`.
- [api] The provider session id is stored encrypted (AES-GCM, key from the server env var `BANK_TOKEN_KEY`). The raw value does not appear anywhere in the database row.
- [api] `DELETE /bank/connections/{id}` revokes the session at the provider (the mock records the call) and sets `status = "revoked"`. Existing transactions stay.
- [component] The Banks screen shows each connection with its status badge: `Active · renews by 30 May 2027`, `Expired · Reconnect`, or `Failed · Try again`.
- [android] Tapping `Connect Revolut` opens the provider page in the in-app browser. Completing the mock flow returns to the app on the Banks screen showing `Active`.

**Verification:**
- New tests: `apps/api/test/bank-connect.test.ts`; mock provider at `apps/api/test/mocks/enable-banking.ts`
- Regression risk: deep-link scheme config in `app.json`.

---

### US-011: Bank sync
**Description:** As a user, I want new bank transactions to appear without doing anything, with a manual refresh when I want it.

**Acceptance Criteria:**
- [api] With a mock account returning 12 transactions (10 booked, 2 pending), `POST /bank/connections/{id}/sync` stores **10** rows with `source = "bank"` and returns `{"added":10}`.
- [api] Running it again when the mock now returns the same 10 plus 3 new booked transactions stores 3 more (13 total) and returns `{"added":3}`.
- [api] A bank transaction that matches an existing CSV-imported row on account, date, amount and normalised description is not inserted again. The existing row is upgraded to `source = "bank"` and keeps its user-set category.
- [api] Revolut internal exchanges (provider `bank_transaction_code` = exchange) are stored with `is_transfer = 1`.
- [api] The scheduled job `0 */6 * * *` syncs every `active` connection. That makes at most 4 unattended calls per account per day, the PSD2 limit.
- [api] When two API processes run the sync job at the same moment, only one of them syncs (PostgreSQL advisory lock). The mock provider records exactly one transactions call per account.
- [api] A manual sync within 10 minutes of the last one returns `429` and `{"error":"Synced recently. Try again in 7 minutes."}`, with the minutes computed from the time left.
- [api] When the provider answers that the consent expired, the connection becomes `status = "expired"` and no transactions are deleted.
- [component] When any connection is `expired`, the Home tab shows the banner `Revolut connection expired — Reconnect` linking to the Banks screen.
- [browser] Pulling to refresh (web: the `Refresh` button) on the Transactions tab with an active mock connection shows `3 new transactions` and the list grows by 3.

**Verification:**
- New tests: `apps/api/test/bank-sync.test.ts`, `apps/api/test/cron.test.ts`
- Regression risk: dedupe with CSV (US-009), categorisation (US-008), recurring detection (US-015).

---

### US-012: Monthly budgets
**Description:** As a user, I want a monthly limit per category so that I can see when I'm overspending.

**Acceptance Criteria:**
- [api] `PUT /budgets` with `{categoryId:<Groceries>, amount:30000, fromMonth:"2026-11"}` stores the budget in base currency (EUR).
- [api] `GET /budgets?month=2026-11` returns Groceries `{budget:30000, spent:24000, remaining:6000, percent:80, status:"ok"}` and Eating out `{budget:6000, spent:7600, remaining:-1600, percent:127, status:"over"}`.
- [api] `status` is `ok` below 85%, `warning` from 85% to 100% inclusive, and `over` above 100%.
- [api] A budget set in November also applies to `month=2026-12` until it is changed. Changing it with `fromMonth:"2026-12"` leaves November's figure untouched.
- [api] `PUT /budgets` with `amount:-100` returns `422` and `{"error":"Budget must be greater than 0"}`.
- [api] Transfers and income never count towards `spent`.
- [component] A budget row renders a progress bar at 80% for Groceries, and the Eating out row shows the red label `€16.00 over`.
- [browser] On the Budgets tab, setting Transport to `100.00` adds a row showing `€74.30 of €100.00` and a 74% bar.

**Verification:**
- New tests: `apps/api/test/budgets.test.ts`, `apps/mobile/components/BudgetRow.test.tsx`
- Regression risk: multi-currency conversion (US-014) feeds `spent`.

---

### US-013: Monthly summary and charts
**Description:** As a user, I want one screen that tells me how the month went.

**Acceptance Criteria:**
- [api] `GET /summary?month=2026-11` returns `{income:250000, spent:120030, net:129970, currency:"EUR"}`.
- [api] The response's `byCategory` lists, largest first: Housing 65000, Groceries 24000, Shopping 12302, Eating out 7600, Transport 7430, Subscriptions 2498, Uncategorised 1200. The values sum to `spent`.
- [api] `trend` contains 6 entries (2026-06 through 2026-11), each with `income` and `spent`. Months without data return `0`, not missing entries.
- [api] Transfers (the EUR→USD exchange legs) appear in no total.
- [component] The Home tab shows `Spent €1,200.30`, `Income €2,500.00` and `Net +€1,299.70`.
- [component] The category chart renders 7 segments, and its legend lists the categories in the same order as `byCategory`.
- [component] For a month with no transactions the Home tab shows `No transactions in October 2026` and an `Add transaction` button, and no chart.
- [browser] Tapping the `Groceries` segment or legend item opens the Transactions tab filtered to Groceries + November, showing 6 rows.
- [browser] The Home tab renders the category chart and the 6-month trend chart with zero console errors. A screenshot is captured as evidence.

**Verification:**
- New tests: `apps/api/test/summary.test.ts`, `apps/mobile/app/(tabs)/index.test.tsx`
- Regression risk: every money-math change. Summary totals are the most visible place errors show up.

---

### US-014: Multi-currency with base-currency totals
**Description:** As a user with EUR and USD accounts, I want every total in my base currency while still seeing original amounts.

**Acceptance Criteria:**
- [unit] `convert(12999, "USD", "EUR", rate 1.15)` → `11303`, rounding half-up to the nearest minor unit.
- [unit] `convert(100, "JPY", "EUR", rate 160)` handles a zero-decimal currency correctly: ¥100 → `63` cents (€0.63 after half-up rounding).
- [api] A daily scheduled job `30 16 * * *` (UTC) stores the ECB reference rates in `fx_rates(date, currency, rate_per_eur)`. The source is `https://api.frankfurter.app/latest?from=EUR`.
- [api] A conversion uses the rate on the transaction's date. If that date has none (weekend or holiday), it uses the most recent earlier date.
- [api] `PATCH /me` with `{baseCurrency:"USD"}` makes `GET /summary?month=2026-11` return `currency:"USD"`. Totals are recomputed and no stored transaction amounts change.
- [api] `PATCH /me` with `{baseCurrency:"ABC"}` returns `422` and `{"error":"Unknown currency"}`.
- [component] The Amazon row shows `−US$129.99` as the main amount and `≈ −€113.03` underneath in secondary text. EUR rows show no secondary line.

**Verification:**
- New tests: `packages/core/src/fx.test.ts`, `apps/api/test/fx.test.ts`
- Regression risk: summary (US-013) and budgets (US-012).

---

### US-015: Recurring payments and subscriptions
**Description:** As a user, I want to see my subscriptions and what they cost per month so that I can cancel ones I forgot about.

**Acceptance Criteria:**
- [unit] `detectRecurring(transactions)` flags a series when the same normalised merchant appears in **3 or more consecutive months**, with day-of-month within ±3 days and amount within ±10%.
- [unit] With seed data the result has exactly **2** series: `netflix` (€13.99, next expected `2026-12-03`) and `spotify` (€10.99, next expected `2026-12-07`).
- [unit] `mercator` (3 times in November alone) is **not** flagged.
- [unit] A merchant that appears in September and November but not October is not flagged.
- [api] `GET /recurring` returns the 2 series and `monthlyTotal: 2498`.
- [api] `PATCH /recurring/{id}` with `{ignored:true}` removes the series from `GET /recurring`, and it isn't re-flagged on the next sync.
- [component] The Recurring screen lists `Netflix €13.99 · next 3 Dec` and `Spotify €10.99 · next 7 Dec`, and a footer `€24.98 per month`.

**Verification:**
- New tests: `packages/core/src/recurring.test.ts`, `apps/api/test/recurring.test.ts`
- Regression risk: runs after every import and sync, so it must stay fast (<200 ms for 5,000 transactions, asserted in the unit test).

---

### US-016: Transfers between own accounts
**Description:** As a Revolut user who exchanges currencies and moves money between pockets, I don't want that counted as spending.

**Acceptance Criteria:**
- [api] `POST /transactions/{id}/mark-transfer` with `{counterpartId}` links two transactions with opposite signs on different accounts of the same user and sets `is_transfer = 1` on both.
- [api] Linking two transactions on the **same** account returns `422` and `{"error":"A transfer needs two different accounts"}`.
- [api] The seed's EUR→USD exchange (`−€200.00` on Revolut EUR, `+US$230.00` on Revolut USD) is a linked transfer, and neither leg appears in `/summary` totals or `/budgets` spent.
- [component] The transaction detail sheet of a transfer leg shows `Transfer to Revolut USD`.

**Verification:**
- New tests: `apps/api/test/transfers.test.ts`
- Regression risk: summary and budget totals.

---

### US-017: Export and delete my data
**Description:** As a user, I want to download my data and delete my account (GDPR).

**Acceptance Criteria:**
- [api] `GET /export.csv` returns `200`, `Content-Type: text/csv`, and a header row `date,account,description,amount,currency,category,is_transfer,source,note` plus one row per transaction. Ana's file has 24 data rows (20 in November + 4 in Sep/Oct).
- [api] A description containing a comma and a quote (`Trgovina "Pri Ani", d.o.o.`) is escaped as `"Trgovina ""Pri Ani"", d.o.o."`.
- [api] `POST /auth/delete-user` (Better Auth `user.deleteUser` enabled) with `{password:"correct-horse-9"}` removes the user and every row that belongs to them, in every table that has a `user_id` column. A `beforeDelete` hook revokes all bank connections at the provider (the mock records the calls) before the rows go. Bor's row counts are unchanged.
- [api] `POST /auth/delete-user` with a wrong password returns `400` or `401` with code `INVALID_PASSWORD` and deletes nothing.
- [browser] Settings → `Delete account` asks for the password and shows the warning text `This permanently deletes all your accounts, transactions and bank connections.` After confirming, the app lands on the Log in screen.

**Verification:**
- New tests: `apps/api/test/export-delete.test.ts`
- Regression risk: a new table added later must be added to the delete cascade. The test asserts that every table with a `user_id` column is empty for the deleted user.

---

### US-018: Email verification and password reset
**Description:** As a user, I want to confirm my email when I sign up and reset my password by email if I forget it.

Better Auth config: `emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true, expiresIn: 86400 }`, `emailAndPassword.sendResetPassword`, `resetPasswordTokenExpiresIn: 3600`, `revokeSessionsOnPasswordReset: true`. Emails go out through nodemailer using `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` (`Money Tracker <no-reply@rovia.net>`). In tests the mailer is swapped for an in-memory outbox. In local development it points at a Mailpit container.

**Acceptance Criteria:**
- [api] Signing up as `new@example.test` puts exactly 1 email in the outbox: to `new@example.test`, from `no-reply@rovia.net`, subject `Confirm your email for Money Tracker`. The body contains a link starting with `https://rovia.net/api/auth/verify-email?token=`.
- [api] Opening that link sets `emailVerified = true`, creates a session (auto sign-in) and redirects to `/`. After that, `POST /auth/sign-in/email` succeeds.
- [api] The same link opened a second time, or a link older than 24 hours, sets nothing and redirects to `/?error=invalid_token`.
- [api] `POST /auth/send-verification-email` with `{email:"new@example.test"}` sends a fresh link. Allowed 3 times per hour per IP; the 4th returns `429`.
- [api] `POST /auth/request-password-reset` with `{email:"ana@example.test", redirectTo:"https://rovia.net/reset-password"}` returns `200` and puts 1 email in the outbox, subject `Reset your Money Tracker password`, with a link to `https://rovia.net/reset-password?token=`.
- [api] The same request for the unknown email `nobody@example.test` returns the same `200` and puts **0** emails in the outbox, so the API never reveals which emails exist.
- [api] `POST /auth/reset-password` with that token and `newPassword:"new-horse-battery-7"` returns `200`. Signing in with the old password then fails with `INVALID_EMAIL_OR_PASSWORD`, signing in with the new one succeeds, and every session Ana had before the reset is deleted.
- [api] Reusing the same reset token, or using it after 1 hour, returns code `INVALID_TOKEN` and leaves the password unchanged.
- [api] `POST /auth/reset-password` with `newPassword:"short"` returns `PASSWORD_TOO_SHORT`.
- [api] `POST /auth/request-password-reset` is limited to 3 per hour per IP; the 4th returns `429`.
- [api] When the SMTP server refuses the connection, sign-up still returns `200`, the error is logged with the recipient address, and the `Resend email` endpoint works once SMTP is back.
- [component] The Log in screen has a `Forgot password?` link opening a form with one email field. After submit it always shows `If an account exists for that email, we sent a reset link.`, whatever the address.
- [browser] Full reset on web: `Forgot password?` → `ana@example.test` → open the Mailpit email → follow the link → `/reset-password` form → enter `new-horse-battery-7` twice → shows `Password changed` → logging in with the new password lands on Home.
- [component] On `/reset-password`, two different passwords show the inline error `Passwords don't match` and send no request.

**Verification:**
- New tests: `apps/api/test/email-verification.test.ts`, `apps/api/test/password-reset.test.ts`, `apps/mobile/app/(auth)/forgot-password.test.tsx`
- dev-browser flow: as above, with Mailpit at http://localhost:8025 (its API `GET /api/v1/message/latest` gives the newest email)
- Regression risk: sign-up flow (US-002). Seed users must be created with `emailVerified = true`, or every other test fails at sign-in.

## 6. Functional Requirements

- FR-1: The app must build for Android (APK/AAB via EAS), iOS (via EAS) and web (static export) from `apps/mobile`.
- FR-2: Sign-up, log-in, log-out and account deletion must use Better Auth (email + password, minimum 10 characters, database sessions with 30-day sliding expiry, database-backed rate limiting, Expo plugin for native). No hand-written password or session code.
- FR-3: Every API read and write must be scoped to the authenticated user's `user_id`. A request for another user's record must return `404`.
- FR-4: Users must be able to create, rename and delete accounts with a name, an ISO-4217 currency and an opening balance.
- FR-5: Users must be able to add, edit and delete manual transactions. Bank-sourced transactions allow only category and note edits.
- FR-6: The transaction list must support month, account, category and text filters, combined with AND, with cursor pagination of 50.
- FR-7: The system must provide 11 default categories and allow custom ones.
- FR-8: The system must categorise new transactions automatically: user rules first, then built-in rules, longest match wins. A user correction can create a rule.
- FR-9: The system must import Revolut CSV statements: completed rows only, fee folded into the amount, deduplicated, all-or-nothing on error, 5 MB limit.
- FR-10: The system must connect bank accounts through an open-banking provider behind a `BankProvider` interface (`listInstitutions`, `startAuth`, `completeAuth`, `listAccounts`, `fetchTransactions`, `revoke`). v1 ships the Enable Banking implementation.
- FR-11: The system must sync active connections every 6 hours and on manual request (rate-limited to once per 10 minutes), and mark expired consents.
- FR-12: The system must store money as integer minor units with a currency code. It must never use floating point for stored amounts.
- FR-13: The system must fetch ECB FX rates daily and convert to the user's base currency using the rate for the transaction date.
- FR-14: Users must be able to set monthly budgets per category that carry forward until changed. Status is `ok`, `warning` or `over`.
- FR-15: The Home tab must show monthly income, spending, net, a category breakdown and a 6-month trend.
- FR-16: The system must detect recurring payments (3+ consecutive months, ±3 days, ±10% amount) and allow ignoring a series.
- FR-17: Transfers between the user's own accounts must be excluded from income, spending and budgets.
- FR-18: Users must be able to export all transactions as CSV and permanently delete their account through Better Auth's delete-user endpoint.
- FR-19: Provider secrets (`ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY`, `BANK_TOKEN_KEY`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`) must exist only in the server's `deploy/.env` (git-ignored, mode 600). None may be committed or shipped in the app bundle. `deploy/.env.example` lists the names with empty values.
- FR-20: The whole backend must run on one self-hosted Linux server with `docker compose up -d`: Caddy (HTTPS via Let's Encrypt, serves the web build, proxies `/api/*` to the API), the API, and PostgreSQL with a named volume.
- FR-21: New users must confirm their email before they can sign in. Users must be able to reset a forgotten password through an emailed link valid for 1 hour, and the reset must log out all their existing sessions. Emails go through the user-provided SMTP server.

## 7. Non-Goals (Out of Scope for v1)

- No payments, transfers or any **write** access to bank accounts. Read-only.
- No shared or family accounts, and no multi-user households.
- No investment, crypto or stock tracking (Revolut trading and crypto rows are ignored on import).
- No receipt scanning or OCR.
- No offline-first sync. The app needs a connection; it may show cached data read-only.
- No push notifications (for example budget alerts). Planned for v2.
- No budget rollover (unspent money carrying to next month).
- No CSV import formats other than Revolut.
- English only. No translations or language switcher in v1.
- No automated backups in v1 (user decision). The PostgreSQL data lives in a named Docker volume only.
- No marketing or notification emails. v1 only sends the verification and password-reset emails.
- No social login, passkeys or two-factor auth in v1. Better Auth has plugins for all three.
- No AI or ML categorisation. Rules only.

## 8. Design Considerations

- **Design: no prototype (user skipped).** There are no visual-parity criteria. Screens follow the structure below, and the copy in the acceptance criteria is binding.
- Navigation: bottom tabs `Home`, `Transactions`, `Budgets`, `Accounts`, `Settings`. Modal sheets for Add/Edit transaction, Add account and Import CSV. Stack screens Banks and Recurring under Settings.
- Expenses show in the default text color with a `−` sign. Income shows in green with `+`. Transfers are grey with no sign colour.
- Every list screen has an empty state with a call to action (`Add transaction`, `Add account`, `Set a budget`, `Connect a bank`).
- Loading uses skeleton rows, not a full-screen spinner. Errors show an inline retry (`Couldn't load transactions. Retry`).
- Light and dark mode follow the system setting.
- Suggested libraries: Expo Router, TanStack Query (server state), `victory-native` or `react-native-gifted-charts` for charts (it must also render on web; decide in US-013).

## 9. Technical Considerations

- **Open-banking provider:** default **Enable Banking**. It covers Revolut and most EU banks, and signs requests with an app-specific RSA key (JWT). The `BankProvider` interface (FR-10) keeps GoCardless Bank Account Data, Salt Edge or Tink as drop-in alternatives. Check which providers accept new sign-ups and what personal or non-commercial use costs before starting US-010.
- **PSD2 limits:** consent lasts at most 180 days, and unattended access is limited to 4 calls per account per day. That is why the cron runs every 6 hours.
- **Self-hosting:** everything runs on your own server with Docker Compose. No Cloudflare and no managed services. Deploy is `git pull && docker compose up -d --build` in `deploy/`. Migrations run automatically when the API container starts.
- **Home server:** the server runs at home. It needs ports 80 and 443 forwarded from the router, and `rovia.net` must follow the home IP (static IP or a dynamic-DNS updater). If the ISP puts the connection behind CGNAT (no public IPv4), port forwarding won't work and a tunnel is needed instead. Check this before US-010, because the bank callback must be publicly reachable.
- **Build before hosting:** every story can be built and fully tested on a dev machine with no server, no real SMTP and no bank contract. Mailpit stands in for SMTP and the mock provider stands in for the bank. Real credentials are only needed at deploy time.
- **Same origin:** Caddy serves the web build and proxies `/api/*` on one domain, so the web session cookie works with `SameSite=Lax` and no CORS. The native apps call `https://rovia.net/api`.
- **Bank callback URL:** the open-banking provider must be able to reach `https://rovia.net/api/bank/callback`, so the server needs a public domain with HTTPS. Local development uses the mock provider.
- **Scheduled jobs:** node-cron runs inside the API process. A PostgreSQL advisory lock stops double runs if you ever start more than one API container.
- **Auth:** Better Auth handles password hashing (its default scrypt), sessions, rate limiting, origin checks and account deletion. `npx @better-auth/cli generate` produces the Drizzle schema for its tables. Secrets: `BETTER_AUTH_SECRET` (32+ random bytes) and `BETTER_AUTH_URL=https://rovia.net` in `deploy/.env`.
- **Email:** sent through your own SMTP server with nodemailer. For mail to land in inboxes and not spam, `rovia.net` needs SPF, DKIM and DMARC DNS records matching that SMTP server. Local development runs Mailpit (`axllent/mailpit`, SMTP on 1025, web UI on 8025) in `deploy/compose.dev.yml`.
- **Search:** a stored `search_text` column (lowercased, diacritics stripped via `unaccent`) with `ILIKE` and a `pg_trgm` index.
- **No backups (v1 decision):** all data lives in the `db-data` Docker volume. Running `docker compose down -v` or losing the disk deletes everything. Revisit before storing real history you can't re-import.
- **Revolut CSV** dates are local time without a zone. Take the date part of `Completed Date` as the booking date.

## 10. Success Metrics

- Time from first launch to first categorised month: under 5 minutes (CSV or bank path).
- At least 80% of imported or synced transactions are categorised automatically, without user action.
- Monthly summary totals match the bank statement to the cent for a test month.
- Fewer than 1 in 50 bank syncs fail for reasons other than expired consent.
- Home tab first render under 1.5 s on a mid-range Android phone with 5,000 transactions.

## 11. Open Questions

1. **Users (assumed open sign-up):** is this just for you, or should strangers be able to register? Single-user would let us drop sign-up rate limits and the GDPR delete flow, but keeping them costs little.
2. **Server:** domain decided: `rovia.net` (web at `https://rovia.net`, API at `https://rovia.net/api`, bank callback `https://rovia.net/api/bank/callback`). DNS A/AAAA records for `rovia.net` must point at the server before Caddy can get its certificate.
3. **Provider choice and cost:** Enable Banking vs GoCardless BAD vs Salt Edge. Who signs the provider contract (private person or company)?
4. **Revolut top-ups (`TOPUP` rows):** should money arriving from your other bank count as a transfer or as income? v1 imports it as income unless it's linked as a transfer by hand.
5. **Sender address:** is `no-reply@rovia.net` right, and does your SMTP server allow sending as that address?

## 12. Verification Checklist

### Per-change coverage

**Change 1: Auth (US-002)**
- [ ] **Frontend**: Sign up and Log in forms with email and password fields, `Log in to Money Tracker` heading
- [ ] **Validation**: short password, bad email, duplicate email → Better Auth error codes, mapped to the UI messages in US-002
- [ ] **Backend storage**: `auth_accounts.password` is a hash (never plaintext), `sessions` row created, 11 default categories created by the sign-up hook
- [ ] **Round-trip**: log in → reload web / relaunch Android → still logged in
- [ ] **Edge cases**: 6th sign-in from one IP in 15 min → 429 (survives restart), logout invalidates session, foreign `Origin` rejected
- [ ] **User scoping**: N/A for sign-up itself. Covered by Change 2

**Change 1b: Email verification and password reset (US-018)**
- [ ] **Frontend**: `Check your email` screen, `Forgot password?` link and form, `/reset-password` form with confirm field
- [ ] **Validation**: mismatched passwords, short new password, expired or reused tokens
- [ ] **Backend storage**: `emailVerified` flips to true. Password hash changes and old sessions are deleted on reset
- [ ] **Round-trip**: sign up → email → link → Home. Forgot → email → reset → sign in with the new password
- [ ] **Edge cases**: unknown email gets the same response and no email, SMTP down does not break sign-up, 4th request per hour → 429
- [ ] **User scoping**: a reset token for Ana can only change Ana's password

**Change 2: Data isolation (US-003)**
- [ ] **Backend**: Ana never receives Bor's records on any route. Other-user ids → 404
- [ ] **Edge cases**: unauthenticated → 401 on every protected route. New routes not in the test list fail the test

**Change 3: Accounts (US-004)**
- [ ] **Frontend**: Add account form (name, currency picker, opening balance)
- [ ] **Validation**: empty name, 61-char name, `XYZ` currency
- [ ] **Backend storage**: `opening_balance_minor` integer, balance = opening + sum
- [ ] **Round-trip**: add `Savings €250.00` → reload → still listed
- [ ] **Edge cases**: delete account with transactions → 409
- [ ] **User scoping**: Bor's account → 404

**Change 4: Manual transactions (US-005)**
- [ ] **Frontend**: amount accepts `,` and `.`, Expense toggle default on
- [ ] **Validation**: zero amount, invalid date, 201-char description, bank-row edit limits
- [ ] **Backend storage**: `amount_minor`, `currency` inherited, `source = manual`
- [ ] **Round-trip**: add Coffee −€4.50 → reload → present
- [ ] **Edge cases**: bank row delete → 422
- [ ] **User scoping**: creating on Bor's account → 404

**Change 5: List, filters, search, pagination (US-006)**
- [ ] **Frontend**: month switcher, account and category filters, search box
- [ ] **Validation**: unknown category id → 422
- [ ] **Backend**: 20 → 6 (Groceries), 20 → 2 (Revolut USD), 20 → 3 (`mercator`), 20 → 0 (`zzzz`)
- [ ] **Round-trip**: filter in URL → refresh → still 6
- [ ] **Edge cases**: zero-result empty state, 80-char truncation, 120-row pagination with no duplicates
- [ ] **User scoping**: search `mercator` never returns Bor's `−€99.00` Mercator

**Change 6: Categories and rules (US-007, US-008)**
- [ ] **Frontend**: category picker, `Always categorise "X" as Y` checkbox
- [ ] **Validation**: duplicate name (case-insensitive) → 409
- [ ] **Backend**: 11 defaults on sign-up. Longest-match and user-over-built-in precedence
- [ ] **Round-trip**: recategorise Starbucks → Pets → reload → Pets
- [ ] **Edge cases**: deleting a category nulls its transactions and drops its rules and budget. User-set categories are never overwritten
- [ ] **User scoping**: Ana's rule `amazon → Shopping` doesn't affect Bor's Amazon rows

**Change 7: Revolut CSV import (US-009)**
- [ ] **Frontend**: Import screen with account picker, file picker, result card
- [ ] **Validation**: missing column, currency mismatch, >5 MB
- [ ] **Backend storage**: 6 imported / 2 skipped. Re-import → 0 / 6 duplicates
- [ ] **Round-trip**: after import, the Revolut EUR list grows by 6
- [ ] **Edge cases**: fee folding (−50.00 + 1.00 → −51.00), EXCHANGE → transfer, identical same-day rows both kept
- [ ] **User scoping**: import into Bor's account id → 404

**Change 8: Bank connection and sync (US-010, US-011)**
- [ ] **Frontend**: Banks screen with status badges, expired banner on Home
- [ ] **Validation**: bad or reused `state` → 400. Denied consent → failed
- [ ] **Backend storage**: encrypted session id, accounts created, 10 then 13 rows, CSV↔bank dedupe
- [ ] **Round-trip**: connect → sync → transactions visible → refresh adds 3
- [ ] **Edge cases**: expiry, 10-minute manual rate limit with exact minutes, pending rows ignored
- [ ] **User scoping**: Ana can't sync or delete Bor's connection (404)

**Change 9: Budgets (US-012)**
- [ ] **Frontend**: progress bars, `€16.00 over` label
- [ ] **Validation**: negative or zero amount → 422
- [ ] **Backend**: Groceries 80% ok, Eating out 127% over. Thresholds 85 and 100
- [ ] **Round-trip**: set Transport €100 → reload → `€74.30 of €100.00`
- [ ] **Edge cases**: carry-forward to December. Change from December leaves November unchanged
- [ ] **User scoping**: Bor's spending never counts in Ana's budgets

**Change 10: Summary and charts (US-013)**
- [ ] **Frontend**: three totals, category chart (7 segments), 6-month trend
- [ ] **Backend**: income 250000, spent 120030, net 129970. `byCategory` sums to spent
- [ ] **Round-trip**: tap Groceries → filtered list with 6 rows
- [ ] **Edge cases**: empty month state, zero-filled trend months, transfers excluded
- [ ] **User scoping**: summary only includes Ana's rows

**Change 11: Multi-currency (US-014)**
- [ ] **Frontend**: original amount plus `≈ €` secondary line for foreign-currency rows
- [ ] **Validation**: unknown base currency → 422
- [ ] **Backend**: half-up rounding, weekend-rate fallback, JPY zero-decimal
- [ ] **Round-trip**: switch base to USD → summary in USD → switch back → EUR totals identical to before
- [ ] **User scoping**: N/A. FX rates are global reference data, not user data

**Change 12: Recurring (US-015)**
- [ ] **Frontend**: Recurring screen and monthly total footer
- [ ] **Backend**: exactly 2 series. Mercator and the gapped merchant not flagged. Ignore persists
- [ ] **Edge cases**: performance <200 ms on 5,000 transactions
- [ ] **User scoping**: `GET /recurring` returns Ana's series only

**Change 13: Transfers (US-016)**
- [ ] **Backend**: link pair, same-account rejection, excluded from summary and budgets
- [ ] **Frontend**: `Transfer to Revolut USD` label
- [ ] **User scoping**: linking with Bor's transaction id → 404

**Change 14: Export and delete (US-017)**
- [ ] **Backend**: 24 export rows, CSV escaping, full cascade, wrong password → nothing deleted
- [ ] **Frontend**: password-confirmed delete with exact warning text
- [ ] **User scoping**: Bor's data untouched by Ana's deletion

### Test data setup

The seed is defined once in `packages/core/fixtures/dev-seed.ts`. `npm run seed:dev` inserts it into the **local** PostgreSQL started by `docker compose -f deploy/compose.dev.yml up -d db`. API tests import the same module, so every number in this PRD has a single source. FX in tests is fixed: **1 EUR = 1.15 USD** for every date.

**User A — `ana@example.test` / `correct-horse-9`, base currency EUR**

Accounts: `Revolut EUR` (EUR, opening €1,000.00), `Revolut USD` (USD, opening $0.00), `Cash` (EUR, opening €100.00)

November 2026 — 20 transactions:

| # | Date | Account | Description | Amount | Category |
|---|---|---|---|---|---|
| 1 | 11-01 | Revolut EUR | ACME d.o.o. salary | +2,500.00 | Income |
| 2 | 11-02 | Revolut EUR | Mercator | −42.50 | Groceries |
| 3 | 11-03 | Revolut EUR | Netflix | −13.99 | Subscriptions |
| 4 | 11-04 | Revolut EUR | OMV | −60.00 | Transport |
| 5 | 11-05 | Revolut EUR | Mercator | −37.80 | Groceries |
| 6 | 11-06 | Revolut EUR | Restavracija Pri Lojzetu | −48.00 | Eating out |
| 7 | 11-07 | Revolut EUR | Spotify | −10.99 | Subscriptions |
| 8 | 11-08 | Revolut EUR | Exchanged to USD | −200.00 | transfer |
| 9 | 11-08 | Revolut USD | Exchanged from EUR | +US$230.00 | transfer |
| 10 | 11-09 | Revolut EUR | Spar | −25.10 | Groceries |
| 11 | 11-10 | Revolut EUR | Stanovanje d.o.o. rent | −650.00 | Housing |
| 12 | 11-12 | Revolut EUR | Lidl | −61.40 | Groceries |
| 13 | 11-14 | Revolut EUR | Starbucks | −5.40 | Eating out |
| 14 | 11-15 | Revolut USD | Amazon | −US$129.99 | Shopping |
| 15 | 11-16 | Revolut EUR | Trgovina z zelo dolgim imenom in posebnimi znaki ČŠŽ & Co. — Ljubljana Center | −9.99 | Shopping |
| 16 | 11-18 | Revolut EUR | Uber | −14.30 | Transport |
| 17 | 11-19 | Revolut EUR | Mercator | −18.20 | Groceries |
| 18 | 11-20 | Cash | Market stall | −12.00 | *(none)* |
| 19 | 11-21 | Revolut EUR | Bolt Food | −22.60 | Eating out |
| 20 | 11-26 | Revolut EUR | Lidl | −55.00 | Groceries |

History for recurring detection (not in November): Netflix −13.99 on 2026-09-03 and 2026-10-03, Spotify −10.99 on 2026-09-07 and 2026-10-07. Ana has 24 transactions in total.

Budgets (from 2026-11): Groceries €300.00, Eating out €60.00.

Derived numbers that the criteria use:

- Groceries: 6 rows, €240.00
- Eating out: €76.00
- Transport: €74.30
- Subscriptions: €24.98
- Housing: €650.00
- Shopping: €9.99 + (129.99 / 1.15 = €113.03) = €123.02
- Uncategorised: €12.00
- **Spent €1,200.30, Income €2,500.00, Net +€1,299.70**
- Filter counts (November, 20 total):
  - Groceries → 6
  - Revolut USD → 2
  - `mercator` → 3
  - `zelo dolgim` → 1
  - `zzzz` → 0
- Balances: Cash €88.00, Revolut USD $100.01

Both seed users are created with `emailVerified = true`. A third user, `unverified@example.test` / `correct-horse-9` with `emailVerified = false` and no data, is used by the `EMAIL_NOT_VERIFIED` criteria.

**User B — `bor@example.test` / `correct-horse-9`** (isolation data): one account `Revolut EUR`, 5 November transactions including `Mercator −€99.00` and `Amazon −€15.00` (uncategorised). None of these may ever appear for Ana.

**Revolut CSV fixture — `packages/core/fixtures/revolut-2026-11.csv`:**
```
Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 10:15:00,2026-11-03 09:00:00,Mercator,-42.50,0.00,EUR,COMPLETED,957.50
CARD_PAYMENT,Current,2026-11-09 18:20:00,2026-11-10 08:00:00,Spar,-25.10,0.00,EUR,COMPLETED,932.40
ATM,Current,2026-11-11 12:00:00,2026-11-11 12:00:05,Cash at Ljubljana Center,-50.00,1.00,EUR,COMPLETED,881.40
EXCHANGE,Current,2026-11-12 09:00:00,2026-11-12 09:00:01,Exchanged to USD,-200.00,0.00,EUR,COMPLETED,681.40
TRANSFER,Current,2026-11-13 20:00:00,2026-11-13 20:00:02,To MAJA NOVAK,-30.00,0.00,EUR,COMPLETED,651.40
CARD_PAYMENT,Current,2026-11-03 07:00:00,2026-11-04 07:00:00,Netflix,-13.99,0.00,EUR,COMPLETED,637.41
CARD_PAYMENT,Current,2026-11-30 22:10:00,,Bolt,-8.40,0.00,EUR,PENDING,
CARD_REFUND,Current,2026-11-29 14:00:00,2026-11-29 14:05:00,Bolt,8.40,0.00,EUR,REVERTED,
```
Expected: 6 imported (1 of them a transfer), 2 skipped. Import it into a **fresh** user in tests, so it doesn't collide with Ana's seeded Mercator/Netflix rows. In dev-browser, import it into a new user too.

**Mock bank provider:** `apps/api/test/mocks/enable-banking.ts` serves Revolut (SI) with 2 accounts. Its first transaction call returns 12 rows (10 booked, 2 pending). After `mock.advance()`, it returns those plus 3 new booked rows. `mock.expire()` makes the next call return the consent-expired error.

**Cleanup:** the local dev database is disposable. `npm run seed:dev -- --reset` drops and re-seeds. API tests get a fresh Testcontainers database per test file, so no cleanup is needed.

### Browser end-to-end (web build at http://localhost:8081, plus Maestro on Android)

- [ ] Local PostgreSQL seeded with `npm run seed:dev -- --reset`
- [ ] Mailpit running (`docker compose -f deploy/compose.dev.yml up -d mailpit`) and the API's SMTP settings pointing at it
- [ ] Every `[browser]` criterion driven in dev-browser: DOM asserted, zero console errors, API calls 2xx
- [ ] Full happy path as Ana:
  - log in → Home shows `Spent €1,200.30`
  - tap Groceries → 6 rows
  - add `Coffee €4.50` (Cash, Eating out) → 21 rows
  - Budgets shows Eating out `€20.50 over`
  - log out
- [ ] Full import path as a new user: sign up → confirm via the Mailpit email → Import the CSV fixture → `6 imported · 0 duplicates · 2 skipped` → Home shows `Spent €162.59`
- [ ] Screenshots captured: Home with both charts, Transactions with filters, Budgets with an over-budget row
- [ ] Visual parity: N/A (no prototype, user skipped)
- [ ] Maestro on Android emulator: `login-persists.yaml` and `bank-connect.yaml` pass

### Suite gates

- [ ] `npm run test` passes. This runs `packages/core` Vitest, `apps/api` Vitest (needs Docker running for Testcontainers) and `apps/mobile` Jest. Run targeted files while iterating and the full suite before pushing to `main`.
- [ ] `npm run types` (tsc `--noEmit` across all workspaces) passes
- [ ] `npm run lint` passes
- [ ] `npx expo export --platform web` builds without errors
- [ ] `docker compose up -d --build` in `deploy/` on a clean VM: health `200`, web app loads
- [ ] `eas build --platform android --profile preview` produces an APK (once, before release)
- [ ] Evidence reported: test output, dev-browser assertions and Maestro results, not "looks good"
