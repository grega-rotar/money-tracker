Status: planned

# Playful redesign (v2 UI), app logo and AI mark

Full PRD with acceptance criteria: [`tasks/prd-playful-redesign.md`](../../../tasks/prd-playful-redesign.md)

## Purpose

Today the app looks like a generic fintech template:
- The icons are the stock Expo placeholders.
- It uses the system font and Tailwind indigo.
- Every screen is built from the same list rows.
- AI is marked by the stock `sparkles` icon: 13 glyphs plus the `Thinking` component's default variant.

This work gives the app a playful "ledger" look with a Duolingo-like feel, built from its own coin motif and without Duolingo's assets (no flame, owl or Duolingo colours):
- surfaces you can press, with a solid lip under them, springy motion and haptics
- a coin mascot (Clink)
- a logging streak with a coin-stack motif (conditional on approving a new API route)
- a budget health ring
- celebrations at real milestones

It also adds a real app logo ("Slot Coin") and an animated AI mark ("Neural Coin").

Design ideas come from Armirana Zemljina (overshoot snap easing, masked line-rise headings, reduced-motion kill switch; `style.css:320,775,871,978`) and ProcessSpace (contrast guard and lint-enforced design rules; `design-system.md:55,313`).

## Scope

The stories are built in this order. UI-015 comes before UI-007. UI-007, the streak chip and the streak celebration depend on open question Q0 (a new API route).

| Order | Story | What it covers |
|---|---|---|
| 1 | UI-001 | Tokens (warm cream and Grape `#5B3DF5`, Gold `#FFC21A`, Mint), Nunito font, motion and haptics tokens, contrast test (text 4.5:1, non-text 3:1), no-raw-hex lint rule, tabular-nums decision |
| 2 | UI-002 | Primitives: Button, IconButton, Fab, Card, Pill, TextField, Badge, Switch; state matrix, large-text `minHeight` rule |
| 3 | UI-002b | Toast tones, Undo action and FIFO queue |
| 4 | UI-003 | Slot Coin logo: iOS icon, Android adaptive and monochrome icons, favicon, splash, in-app `Logo` |
| 5 | UI-004 | `AiMark` (Neural Coin: idle, thinking, done) replaces every `sparkles` use |
| 6 | UI-005 | Clink mascot (idle, cheer, sleepy, oops, worried) in empty, success and error states |
| 7 | UI-006 | Tab bar and screen transitions |
| 8 | UI-015 | Settings: Haptics and Reduce motion switches |
| 9 | UI-007 | Logging streak: API route, chip and sheet (conditional on Q0) |
| 10 | UI-008 | Home redesign with the budget health ring |
| 11 | UI-009a | Transactions: day totals, actions sheet, undoable delete |
| 12 | UI-009b | Transactions: swipe panes, screen-reader actions, new-row flash |
| 13 | UI-010 | Add-transaction feedback and streak-milestone celebration with confetti |
| 14 | UI-011 | Budgets: health badge, pace tick, worried-mascot strip |
| 15 | UI-012 | Import and smart-import celebrations; dashed "AI suggested" category chip |
| 16 | UI-013 | Insights restyle: gradient border, gold tip numbers, chunky suggestion pills |
| 17 | UI-014 | Auth screens |
| 18 | UI-016 | Accessibility, reduced motion and web parity sweep |

Out of scope:
- achievements or badges, an onboarding path, sounds, streak freezes
- a manual theme override, an About/version row, a word-by-word Ask answer reveal
- iOS dark and tinted icon variants, apple-touch and PWA icons
- real smart-import progress
- new tables
- a date picker or a custom keypad
- list virtualisation
- structural redesign of Accounts, Categories, Recurring and Banks
- merchant logos
- Lottie, Skia, gradient and blur libraries

## Stack

Expo SDK 58 + Expo Router (`apps/mobile`), Hono API (`apps/api`), `packages/core`. Nothing in the fixed stack changes.

New mobile dependencies, installed with `npx expo install` (checked with `npx expo install --check`, `npx expo-doctor` and a web export):
- `react-native-svg`
- `expo-font` and `@expo-google-fonts/nunito`
- `expo-splash-screen`
- `react-native-gesture-handler` (today only a transitive dependency)

`@resvg/resvg-js` is a new dev dependency, used only by `scripts/build-icons.mjs`. If it fails to install, hand-exported PNGs are committed instead.

The PNGs are rendered in place into `apps/mobile/assets/*.png`, replacing the six Expo placeholders under the same names. The splash, icon, font and gesture changes need a new native build (APK).

## Data model

No new tables or migrations.

The streak reads the existing `transactions.created_at` and `transactions.source` columns. Only rows with `source` set to `manual`, `csv` or `smart` count; bank sync rows are excluded. Days are local calendar days in the client's time zone.

New user preferences live on the device only, not on the server. They are stored in SecureStore under the key `prefs.v1`, or in localStorage on web:

| Preference | Values |
|---|---|
| `haptics` | boolean (default on) |
| `reduceMotion` | boolean (default off) |

## Routes

`GET /api/streak?tz=<IANA zone>` (conditional on Q0)

- Needs a session. Without one it returns 401 `{"error":"Unauthorized"}`.
- `tz` defaults to UTC. An unknown zone returns 422 `{"error":"Unknown time zone"}`.
- 200 returns `{current, todayLogged, today, days:[{date, logged}] ×7}`.
- `current` counts consecutive local days ending today, or ending yesterday if nothing is logged today yet.
- Rows with `created_at` later than the current time are ignored.
- The data is scoped to the user; another user's rows never count.
- The app factory gains an optional `now` clock so tests can fix the date.

The UI also uses these existing routes, all unchanged:
- `/api/summary`, `/api/budgets`
- `/api/transactions` (PATCH and DELETE)
- the import, smart-import and insights routes

New pure functions in `packages/core`:
- `currentStreak`, `STREAK_MILESTONES` = [3, 7, 14, 30, 60, 100, 365], `crossedMilestone`
- `budgetHealth`, which returns `over` if spent > budget, else `on-track` if spent% ≤ pace% + 5, else `watch`
- `healthSummary` and `sortByHealth`

## Key decisions

**Brand and visuals**
- Logo: Slot Coin, a gold coin with a Grape slot on a Grape square. PNGs are rendered from SVG sources with `npm run icons -w apps/mobile`. The Android foreground is scaled to 0.85 to sit inside the safe circle; the splash image is cropped to the coin.
  - Alternatives: Stacked Bars, Wallet Face, Coin Strata.
- AI mark: Neural Coin, a magenta-to-Grape gradient core with a dashed orbit and three nodes (a simpler solid-orbit form at 18 px and below). While thinking, the nodes orbit and the core pulses. When done, the nodes collapse and a check draws. It is hidden from screen readers when nearby text already says "AI".
  - Alternatives: Morph Blob, Constellation.
  - The string `sparkles` is banned by a lint rule.
- Mascot: Clink, a gold coin with dark ink features in both schemes, mapped to states in one table (empty → sleepy, error → oops, success → cheer, nothing new → idle, over budget → worried; AI unavailable uses the AI mark).
- Font: Nunito, weights 500, 700, 800 and 900. Amounts use tabular figures if Nunito honours them on web (measured in UI-001), otherwise the system font. If fonts haven't loaded after 3000 ms, the app falls back to the system font. Text scales with the OS up to a per-style cap, and every component height is a minimum.
- Chunky surfaces: every pressable has a face and a solid lip. Pressing moves it down 60 ms; releasing springs back. Static cards are flat with a 2 px outline and no blur shadows.
- Every colour, including state colours (disabled, danger outline, toast icons, health fills), is a named token with light and dark values.

**Locked by existing tests**
- Four light colours: `text #111418`, `income #15803D`, `danger #C62828`, `transfer #8A8F98`.
- All `ui-v2.md` §1.1 testIDs and text nodes.
- The five tabs and the `Expense` switch.
- The colour contrast test requires 4.5:1 for text and 3:1 for non-text UI (control borders, health fills, toast icons). Known exceptions: the locked light transfer grey and disabled labels.

**Interaction**
- Gamification is limited to the streak, the health ring and celebrations. Celebrations happen at streak milestones, a CSV import of at least one row, and a smart-import commit, at most once per milestone per session. There is no XP and there are no badges.
- Swipe actions: swiping left reveals Delete (non-bank rows only), swiping right reveals Category. Each also has a long-press, right-click, keyboard and screen-reader equivalent.
- Delete is deferred by 5 s behind an Undo toast and flushed when the screen closes or the app goes to the background.
- Reduced motion (OS setting, in-app switch, or under Jest) shows final values at once, runs no loops and shows no confetti; sheets and toasts fade only. The press compression stays.
- Haptics: native only, can be turned off. Selection on press-in, light impact on long-press and swipe threshold, medium impact on destructive buttons, success, warning on delete, error on validation.

**Process**
- Stories branch from `v2-smart-import-redesign`, one branch per story (`ui-00X-…`). A full-build run instead uses the single branch `v2-ui-build` with a draft PR. Never merge.
- `[android]` criteria are reported as NOT RUN because this machine has no emulator.
