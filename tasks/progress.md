# Money Tracker v1 — build progress

Full-build run on branch `v1-build`. One line per story in build order. A new session resumes from the first story that isn't DONE.

| Story | Title | Status | Commit | NOT RUN / FAIL |
|---|---|---|---|---|
| US-001 | Monorepo scaffold and quality gates | DONE | 52021a4 | Compose check ran with `BIND_ADDR=127.0.0.1` because Tailscale holds `0.0.0.0:443` on this machine |
| US-002 | Sign up, log in, log out (Better Auth) | DONE | edada00 | [android] login-persists.yaml NOT RUN: no emulator. [browser] FAIL on literal text only: Home heading shows `December 2026` (the actual current month), PRD expects `November 2026`; rest of the flow PASS (run after US-018) |
| US-018 | Email verification and password reset | DONE | 3954697 | |
| US-003 | Per-user data isolation | DONE | 1d8823b | List-route check for /categories, /budgets, /summary, /recurring, /bank/connections, /export.csv runs as each later story registers the route |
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
| US-017 | Export and delete my data | NOT STARTED | | |

## Environment notes

- Docker is used through `sg docker -c "<cmd>"` (the session's shell does not carry the docker group).
- No Android emulator, adb or Maestro on this machine: every `[android]` criterion is NOT RUN.
