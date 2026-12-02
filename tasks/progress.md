# Money Tracker v1 — build progress

Full-build run on branch `v1-build`. One line per story in build order. A new session resumes from the first story that isn't DONE.

| Story | Title | Status | Commit | NOT RUN / FAIL |
|---|---|---|---|---|
| US-001 | Monorepo scaffold and quality gates | DONE | 52021a4 | Compose check ran with `BIND_ADDR=127.0.0.1` (Tailscale holds `0.0.0.0:443` here). Re-run at the end of the build: PASS with a `deploy/.env`; FAIL on a truly clean machine without one, since the API now requires its FR-19 secrets at startup (Caddy answers 502) |
| US-002 | Sign up, log in, log out (Better Auth) | DONE | edada00 | [android] login-persists.yaml NOT RUN: no emulator. [browser] FAIL on literal text only: Home heading shows `December 2026` (the actual current month), PRD expects `November 2026`; rest of the flow PASS (run after US-018) |
| US-018 | Email verification and password reset | DONE | 3954697 | |
| US-003 | Per-user data isolation | DONE | 1d8823b | All 8 list routes isolation-checked by the end of the build (each enabled as its story registered it) |
| US-004 | Accounts | DONE | 8ae74e2 | PRD conflict: "Revolut EUR, Revolut USD, Cash in that order (sorted by name)" — alphabetical would put Cash first; implemented the explicit order (creation order) |
| US-005 | Add, edit and delete a transaction by hand | DONE | b36e11b | |
| US-006 | Transaction list with search, filters and pagination | DONE | 88a96c7 | |
| US-007 | Categories | DONE | 8aa7eaf | |
| US-008 | Automatic categorisation (merchant rules) | DONE | 9bf2968 | |
| US-016 | Transfers between own accounts | DONE | 31621c6 | /summary and /budgets exclusion asserted in summary.test.ts and budgets.test.ts |
| US-014 | Multi-currency with base-currency totals | DONE | 3173ffd | "PATCH /me USD → /summary in USD" asserted in summary.test.ts (US-013) |
| US-009 | Revolut CSV import | DONE | 70f4bdf | |
| US-013 | Monthly summary and charts | DONE | bb72853 | |
| US-012 | Monthly budgets | DONE | fc44730 | |
| US-015 | Recurring payments and subscriptions | DONE | 5f1157e | |
| US-010 | Connect a bank (Revolut via open banking) | DONE | a639974 | [android] bank-connect.yaml NOT RUN: no emulator. The real Enable Banking client is not exercised (no credentials; mock only in this phase) |
| US-011 | Bank sync | DONE | 47fe611 | |
| US-017 | Export and delete my data | DONE | 6cd3ce5 | |

## Environment notes

- Docker is used through `sg docker -c "<cmd>"` (the session's shell does not carry the docker group).
- No Android emulator, adb or Maestro on this machine: every `[android]` criterion is NOT RUN.

## End-of-build checks

- PRD §12 happy path as Ana (web): Home `Spent €1,200.30` → Groceries 6 rows → add Coffee → 21 rows → Budgets `Eating out €20.50 over` → log out. PASS, zero console errors.
- PRD §12 import path: new user, sign up, confirm via Mailpit, import fixture → `6 imported · 0 duplicates · 2 skipped (pending or reverted)` → Home `Spent €162.59`. PASS.
- `docker compose up -d --build` in `deploy/` with a `deploy/.env`: health 200, web app served, deep links served.

## v2 UI (prd-playful-redesign)

Tracked in detail in `tasks/progress-playful-redesign.md`.

- UI-001: DONE. Tabular-nums measurement on web: `1111` = 102.00 px, `8888` = 102.00 px (Nunito_900Black, 44 px) → equal, amounts use Nunito.
