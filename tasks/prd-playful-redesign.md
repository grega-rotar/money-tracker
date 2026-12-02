Status: planned · Author date: 2026-12-02

# PRD: Playful redesign (v2 UI), app logo and AI mark

## 1. Introduction

The app works, but it looks like a 2023 fintech template, and the audit agrees:

- **Branding:** the app icon, adaptive icon, favicon and splash are still the untouched Expo blueprint placeholders in `apps/mobile/assets/*.png`. The in-app `AppMark` (three white bars on indigo) appears only on the auth screens and matches nothing else.
- **Type and colour:** the system font everywhere, Tailwind indigo `#4F46E5` as primary, and flat fills with soft shadows that disappear in dark mode.
- **Repetition:** almost every screen is the same white `ListGroup` with a 40 px avatar, two lines and a chevron.
- **AI marking:** AI is marked by the stock Ionicons `sparkles` glyph: 13 rendered glyphs plus the `Thinking` component's default `variant="sparkles"` (the full list is the UI-004 table, the single source of truth).
- **Feedback:** there is almost none. Buttons, the FAB and cards give no haptics. Errors and deletes give no haptic. There is no undo and no celebration.

This PRD changes the app's look to a **"playful ledger"** direction: Duolingo-like tactility (chunky pressable surfaces with a solid lip, bouncy springs, a mascot, a streak and celebrations) built from this app's own subject, coins and ledgers. The playfulness never gets in the way of reading money. It borrows the feel, never Duolingo's assets (§8.1).

It takes from two internal references (exact sources in §8.1):

- **Armirana Zemljina:** one loud accent on a calm base, an overshoot "snap" easing `cubic-bezier(.34,1.56,.64,1)`, masked line-rise headlines, and a full reduced-motion kill switch.
- **ProcessSpace:** a contrast guard on colour tokens, and design rules enforced by lint `no-restricted-syntax`.

It also delivers a real **app logo** ("Line M") on every platform surface, and replaces every `sparkles` use with an animated **AI mark** ("Bot Buddy") that has idle, thinking and done states.

Scope: `apps/mobile` (Android, iOS and web from one Expo codebase), plus **one** read-only API route (`GET /api/streak`) that the streak needs. That route is conditional on §11 Q0. No new tables, no migrations, no changes to AI, import or bank behaviour.

### Clarifying questions

The questions were skipped at the user's request. Every assumption is listed in §11 Open Questions, marked **(assumed)**, for the user to confirm or change before UI-001 starts.

### Relation to earlier documents

- `tasks/prd-money-tracker-v1.md` stays the source of truth for behaviour. This PRD changes presentation, adds the streak route, and adds client-only interactions: swipe, long-press, undo and celebrations.
- `docs/design/ui-v2.md`:
  - **§1.1 stays binding.** That covers the locked light colours, the testIDs, the single-Text totals, the `New transaction` quick action name, the `Expense` switch and the `/import` copy.
  - **§2 onwards is superseded** by §8 of this PRD wherever they conflict. UI-001 adds a one-line note saying so at the top of `ui-v2.md`.

## 2. Goals

- Ship a distinctive brand: one logo used for the app icon, Android adaptive icon (with monochrome), iOS icon, favicon, splash and in-app mark. No Expo placeholder asset remains (checked by git blob hash in UI-003).
- Replace all 13 rendered `sparkles` glyphs plus the `Thinking` default variant (UI-004 table) with one `AiMark` component that animates while AI is working and confirms when it is done.
- Make every primary action tactile: a solid lip, a press-down, a spring release and a haptic on native.
- Add three data-backed delight mechanics: a **logging streak** (conditional on §11 Q0), a **budget health ring** and **celebrations** (confetti plus mascot) at real milestones.
- Give the app a mascot, **Clink**, used in empty, success, error and over-budget states.
- Keep every existing test, testID and locked colour green, and keep the app fully usable with reduced motion, screen readers, keyboard (web), large text and haptics off.
- Make design rules checkable: contrast tests on all tokens (text 4.5:1, non-text 3:1), a lint rule against raw hex in screens, components and lib, and a lint rule against `sparkles`.

## 3. Glossary

- **Lip:** a solid, darker band under a pressable surface (no blur shadow). On press, the face moves down by the lip depth so it looks physically pushed.
- **Face:** the top coloured layer of a chunky surface.
- **Grape:** the brand primary, `#5B3DF5`. **Gold:** the accent `#FFC21A`, used for the logo coin, the streak, celebrations and the mascot. **Mint:** the graphic income colour `#12B886`.
- **Streak:** the number of consecutive local calendar days, ending today (or yesterday if nothing is logged yet today), on which the user added at least one transaction by hand or by import.
- **Health:** a budget's state relative to the month's pace. One of `on-track`, `watch` or `over` (FR-9, UI-008).
- **Clink:** the coin mascot (§8.9).
- **AiMark:** the animated "Bot Buddy" AI glyph, a small robot head (§8.8).
- **Motion enabled:** `useMotionEnabled()` returns true. It is false under Jest, under OS reduced motion, and when the in-app "Reduce motion" switch is on (UI-015).
- **Decorative:** an element hidden from assistive technology (`accessible={false}`, `importantForAccessibility="no-hide-descendants"`, `aria-hidden` on web) because nearby text already says the same thing.

## 4. Architecture summary

- **New native/JS dependencies** (all via `npx expo install` in `apps/mobile`, SDK 58 versions):
  - `react-native-svg`
  - `expo-font` and `@expo-google-fonts/nunito`
  - `expo-splash-screen`
  - `react-native-gesture-handler` (declared explicitly; today it is only hoisted transitively in the root `node_modules`)
- **New dev dependency:** `@resvg/resvg-js`, used only by `apps/mobile/scripts/build-icons.mjs` to render SVG to PNG. It is not bundled into the app. If it fails to install (native addon, CI or ARM), fall back to committed hand-exported PNGs (§11 Q13) and report it.
- **New mobile modules:**
  - `components/brand/{Logo,AiMark,Clink,Confetti,StreakCoin}.tsx`
  - `components/home/{StreakChip,StreakSheet,HealthRing}.tsx`
  - `components/CelebrationSheet.tsx`
  - `components/RowActionsSheet.tsx`
  - `lib/prefs.ts` (per-device preferences: haptics and reduce motion)
  - `lib/contrast.ts` (WCAG contrast maths used by tests)
- **New core modules (pure TS):**
  - `packages/core/src/streak.ts`: `currentStreak`, `STREAK_MILESTONES`, `crossedMilestone`
  - `packages/core/src/budget-health.ts`: `budgetHealth`, `healthSummary`, `sortByHealth`
- **New API (conditional on §11 Q0):** `apps/api/src/routes/streak.ts` and `apps/api/src/services/streak.ts`. They read the existing `transactions` table. No new table and no migration. `AppDeps` gains `now?: () => Date` (default `() => new Date()`), and `startSeeded({ now })` passes it through `createTestApp` to `createApp(deps)`.
- **Assets:** source SVGs in `apps/mobile/assets/brand/*.svg`. PNGs are rendered **in place** into `apps/mobile/assets/*.png`, overwriting the six Expo placeholders under the same file names, so every `app.json` path stays `./assets/<name>.png`. A new script `npm run icons -w apps/mobile` does the rendering.
- **Lint:** the new rules go in the root `eslint.config.mjs`, because `npm run lint` is `eslint .` at the root and `apps/mobile` has no lint script of its own.
- **Jest changes:**
  - `jest.setup.ts` mocks `expo-font` (`useFonts` → `[true, null]`) and `expo-splash-screen` (no-op functions).
  - It maps `react-native-svg` to its official Jest-safe components (or plain Views carrying `testID` and accessibility props if those fail).
  - `test/reanimated-mock.ts` gains `useAnimatedProps`, `createAnimatedComponent`, `withRepeat`, `withSequence`, `withDelay`, `withDecay`, `cancelAnimation` and `Easing.*`.
  - `jest.setup.ts` mocks `react-native-gesture-handler` with its official `jestSetup`.

## 5. User Stories

### Verification layer tags used in this PRD

| Tag | Tool | Location |
|---|---|---|
| `[unit]` | Vitest | `packages/core/**/*.test.ts` |
| `[api]` | Vitest + Hono `app.request()` against real Postgres 17 (Testcontainers), fresh DB per file, `startSeeded()` | `apps/api/test/**/*.test.ts` |
| `[component]` | Jest + React Native Testing Library (Jest renders light mode, iOS platform, motion off unless the test wraps the tree in `MotionOverride value={true}`) | `apps/mobile/**/*.test.ts(x)`, next to the file under test |
| `[browser]` | dev-browser against `npm run web` (http://localhost:8081), dev DB seeded with `npm run seed:dev -- --reset`, logged in as `ana@example.test` / `correct-horse-9` unless stated | n/a |
| `[android]` | Maestro, `apps/mobile/e2e/*.yaml` | **No emulator on this machine. Report every `[android]` criterion as NOT RUN with that reason.** |

Rules for every `[browser]` criterion:
- Assert zero console errors and that every API request returned 2xx (or the stated status).
- Check light mode (`prefers-color-scheme: light`) unless a criterion says dark.
- Home defaults to the **current** month. Ana's seed has no rows after November 2026, so any criterion that needs her data opens `/?month=2026-11` (or another explicit month).
- Screenshots are attachments for the user's review only. They never decide PASS or FAIL; computed-DOM reads do.

Rules for every story:
- Every existing test keeps passing, and the full `ui-v2.md` §1.1 testID list stays present with the same meaning.
- A test that asserts an old *non-locked* visual value which this PRD changes (for example a Button height of 52) is updated in the same commit, and the story's report lists it.
- `npm run test`, `npm run types` and `npm run lint` pass.

### Build order

One story per session, in this order. Later stories depend on earlier primitives.

UI-001 → UI-002 → UI-002b → UI-003 → UI-004 → UI-005 → UI-006 → UI-015 → UI-007 → UI-008 → UI-009a → UI-009b → UI-010 → UI-011 → UI-012 → UI-013 → UI-014 → UI-016

- UI-015 (preferences) comes before UI-007 because the haptics and reduce-motion preferences feed `lib/motion.ts`, which every later story uses.
- **Conditional on §11 Q0 (streak API):** UI-007, the streak parts of UI-008 (the `streak-chip` in the top bar) and the streak-milestone celebration in UI-010. If Q0 is answered "no", skip UI-007, drop those parts and mark the affected criteria NOT RUN (descoped). UI-001 to UI-006 and UI-015 never depend on the streak.

---

### UI-001: Design tokens, Nunito font and design lint rules

**Description:** As a user, I want the app to have one coherent, warm and legible look in light and dark, so that it stops looking like a template. As a developer, I want every colour and type style to come from one token file that tests check, so that the look cannot drift.

**Acceptance Criteria:**
- [component] `lib/theme.ts` exports `palette.light` and `palette.dark` with exactly the hex values in §8.2 (every row, including the new state tokens). Four values are locked and unchanged: light `text` `#111418`, `income` `#15803D`, `danger` `#C62828`, `transfer` `#8A8F98`. A test asserts each of the 4 locked values by key.
- [component] `lib/theme.test.ts` computes the WCAG 2.x contrast ratio with `lib/contrast.ts` and asserts:
  - ≥ 4.5:1 for every text pair listed in §8.2 "Required contrast pairs", in both schemes.
  - ≥ 3:1 for every pair listed in §8.2 "Non-text pairs", in both schemes.
  - Nothing for the pairs in §8.2 "Known exceptions, not asserted".
  - The test fails if any pair is lowered. Checked by temporarily setting light `muted` to `#9A96B8`: the test fails, naming `muted/background`.
- [component] `lib/contrast.ts` returns 18.16 (±0.01) for `contrast("#111418", "#FFFDF7")` and 6.12 (±0.01) for `contrast("#FFFFFF", "#5B3DF5")`.
- [component] `lib/tokens.ts` exports:
  - `radius` = `{xs:8, sm:12, md:16, lg:20, xl:28, pill:999}`
  - `lip` = `{button:4, buttonSm:3, icon:3, fab:5, card:4, hero:6}`
  - the `type` scale in §8.3, where every style has a `fontFamily` from `Nunito_500Medium | Nunito_700Bold | Nunito_800ExtraBold | Nunito_900Black`, **no** `fontWeight` key, and the `maxFontSizeMultiplier` in §8.3
  - and `type.display.fontVariant` equal to `["tabular-nums"]`.
- [component] `app/_layout.tsx` calls `SplashScreen.preventAutoHideAsync()` at module load and `useFonts({Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black})`. It hides the splash and renders the navigator when fonts load, or after 3000 ms if they have not, falling back to the system font. Test: with `useFonts` mocked to `[false, null]` and fake timers, `RootNavigator` is not rendered at 2999 ms and is rendered at 3000 ms. With `[true, null]` it renders at once.
- [component] `lib/motion.ts` exports:
  - `durations` = `{press:60, fast:150, base:220, slow:450, count:600, countMonth:400, ring:700, celebrate:2200}`
  - `easings` with keys `out`, `in`, `inOut` (unchanged curves) plus `overshoot` = bezier(.34,1.56,.64,1)
  - `springs` = `{press:{damping:20,stiffness:300}, release:{damping:14,stiffness:420,mass:0.6}, bounce:{damping:9,stiffness:260}, pop:{damping:10,stiffness:300}, sheet:{damping:26,stiffness:260}}`
  - and `MotionOverride`, a context provider whose value, when set, is returned by `useMotionEnabled()` instead of the computed value.
- [component] `haptics` in `lib/motion.ts` exposes `selection`, `success`, `warning`, `error`, `impactLight` and `impactMedium`. With `Platform.OS = "ios"` each calls the matching `expo-haptics` function once (`selectionAsync`, `notificationAsync(Success|Warning|Error)`, `impactAsync(Light|Medium)`). With `Platform.OS = "web"` none is called.
- [component] No-raw-hex lint rule, in the root `eslint.config.mjs`:
  - Scope: `apps/mobile/{app,components,lib}/**/*.{ts,tsx}`, excluding `**/*.test.{ts,tsx}`, `apps/mobile/components/brand/**` and `apps/mobile/lib/theme.ts`.
  - Adding the line `const x = "#123456";` to `apps/mobile/app/(tabs)/index.tsx` makes `npm run lint` fail with the message `Use a colour token from lib/theme.ts`.
  - The same line in `apps/mobile/lib/theme.ts`, `apps/mobile/components/brand/Logo.tsx` or any `*.test.tsx` passes.
  - The 5 existing hex literals in non-test files move to tokens: `components/TransactionForm.tsx:168` and `:169`, `components/import/RowEditorSheet.tsx:118` and `:119`, and `components/ui.tsx:244` (all `#FFFFFF`; they become `onPrimary` or `onDanger` as their background dictates). Test files keep their literal hex assertions unchanged.
  - `npm run lint` passes.
- [component] Dependencies: in `apps/mobile`, `npx expo install --check` reports no mismatches, `npx expo-doctor` passes, and `npm run export:web -w apps/mobile` succeeds. The command output is in the story report. (This criterion repeats in UI-003, UI-004 and UI-009b after each new dependency.)
- [component] `components/BalanceHeader.tsx` gives the spent total text node `testID="home-spent"` (text unchanged).
- [browser] Tabular figures decision (§11 Q4), decided up front: on `/?month=2026-11`, create two spans with the `display` style's computed font (`getComputedStyle(home-spent).font`) and the text `1111` and `8888`; measure `getBoundingClientRect().width`.
  - If the widths are equal (±0.5 px), Nunito honours `tabular-nums`: amounts use Nunito, and the next criterion checks for `Nunito_900Black`.
  - If not, amounts use the system font with `tabular-nums` (FR-2 fallback), and the next criterion checks that the amount's `font-family` does **not** contain `Nunito`.
  - The measured widths and the outcome are recorded in `tasks/progress.md` on the UI-001 line.
- [browser] With the dev DB seeded, `/?month=2026-11` in light mode:
  - `getComputedStyle(document.body).backgroundColor` (or the root view's background) is `rgb(255, 253, 247)`.
  - `[data-testid="home-spent"]` has text `Spent €1,200.30` and a computed `font-family` containing `Nunito_900Black` (or the system font, per the decision above).
  - In dark mode (emulated `prefers-color-scheme: dark`) the background is `rgb(20, 18, 43)`.
- [component] The full existing mobile suite passes. `TransactionRow.test.tsx` and `BudgetRow.test.tsx` still pass with no change to their colour assertions.

**Verification:**
- New tests:
  - `apps/mobile/lib/theme.test.ts`
  - `apps/mobile/lib/contrast.test.ts`
  - `apps/mobile/lib/motion.test.ts`
  - `apps/mobile/app/_layout.test.tsx` (extend)
  - a lint rule test (`apps/mobile/test/no-raw-hex.test.ts`, run by Jest, using ESLint's `RuleTester` or the `ESLint` API against the root config)
- Fixture: none. Tokens are literals.
- dev-browser flow: `npm run seed:dev -- --reset` → `npm run web` → log in as Ana → `/?month=2026-11` → measure `1111` vs `8888` → read the body background and the font-family of `home-spent` → emulate dark → read the background again.
- Regression risk: every screen's colours change. Locked light colours must not change. Font metrics change line breaks (`adjustsFontSizeToFit` on BalanceHeader). Splash hold could blank the app if fonts fail, which the 3000 ms fallback covers.

---

### UI-002: Chunky primitives: Button, IconButton, Fab, Card, Pill, TextField, Badge

**Description:** As a user, I want buttons and cards that feel physical and answer every tap, so that the app feels alive and I know my tap registered.

**Acceptance Criteria:**
- [component] `Button` keeps its props API (`title`, `onPress`, `loading`, `variant`, `disabled`, `icon`, `size`, `fullWidth`, `testID`) and adds `variant` values `success`, `gold` and `dangerSolid`. For each variant in the §8.6 Button table, the face View (`testID="{testID}-face"` when a testID is given) has the table's face `backgroundColor` (resolved from the token), and the lip container has the lip colour and `paddingBottom` 4 (md/lg) or 3 (sm).
- [component] Pressing a `Button` (`fireEvent(button, "pressIn")`) calls `Haptics.selectionAsync` once. A `dangerSolid` Button calls `Haptics.impactAsync(ImpactFeedbackStyle.Medium)` on `pressIn` and not `selectionAsync`. A disabled Button calls neither, and `onPress` is not called on press. The disabled face is `surface3` `#ECE8F8`, the label `disabledText` `#8F89B8`, and there is no lip.
- [component] `Button loading` renders the accessibility state `{busy: true}`, hides the title text, renders `testID="button-loading-dots"` with 3 children, and its measured width style equals the non-loading width style (min width is fixed from the title's layout).
- [component] `IconButton` (48×48 visual, radius 14, lip 3) and `Fab` (64×64, radius 22, lip 5, Grape face, `add` icon 28 `onPrimary`) call `Haptics.selectionAsync` on `pressIn`. Fab's accessibility label stays as given (`"Add transaction"` on Transactions).
- [component] `Card` without `onPress`: `borderWidth` 2, `borderColor` = `outline`, `borderRadius` 20, and no `shadow*`/`elevation`/`boxShadow` style. `Card` with `onPress` also has a lip View with `paddingBottom` 4 in `outline` colour.
- [component] `Pill` selected: `backgroundColor` `#5B3DF5`, label colour `#FFFFFF`, lip `#3F25C7` with depth 3. Unselected: `backgroundColor` `#FFFFFF`, `borderWidth` 2 in `outlineStrong` `#8F89B8`, label `#111418`. `minHeight` 40 and `hitSlop` `{top:4, bottom:4}`. `accessibilityRole` (`radio`/`button`) and `accessibilityState.checked/selected` are unchanged.
- [component] `TextField`:
  - Unfocused border is 2 px `outlineStrong` `#8F89B8`.
  - Focusing gives the border colour `#5B3DF5` and renders `testID="field-focus-ring"`.
  - With `error="Enter an amount"`, the border is `#C62828` and the text `Enter an amount` is rendered with `accessibilityRole="alert"`.
  - `minHeight` is 52 by default and 80 for `variant="amount"`, and the amount input font is `Nunito_900Black` at size 44.
- [component] `Badge.tsx` exports `BADGE_TONES = ["neutral","income","warning","danger","ai","primary","gold"] as const` and `type BadgeTone = typeof BADGE_TONES[number]`, and exports `toneColors(tone, c)`. Each tone renders the fg/bg pair in the §8.6 Badge table at `minHeight` 24, radius 8, Nunito ExtraBold 12 uppercase.
- [component] Large text: every height in §8.6 is a `minHeight`, never a fixed `height`. Rendering `Button` (all sizes) and `Pill` under a font scale of 2 (mock `PixelRatio.getFontScale` → 2) produces no `height` key in the flattened face style, only `minHeight`. Label text sets `maxFontSizeMultiplier` per §8.3.
- [component] Switch: every RN `Switch` other than the locked `Expense` switch uses `trackColor={{true: primary, false: outlineStrong}}`, `thumbColor` `surface`, `ios_backgroundColor` `outlineStrong`. Tested on the Settings switches added in UI-015 (this story adds the shared `ThemedSwitch` wrapper in `components/ui.tsx` and a unit test for it).
- [component] Error haptic: submitting `TransactionForm` with an empty amount shows `Enter an amount` and calls `Haptics.notificationAsync(NotificationFeedbackType.Error)` once. The existing `TransactionForm.test.tsx` assertions still pass.
- [component] `app/(tabs)/budgets.tsx`'s header `Set a budget` Button (today at line 116) gets `testID="budgets-set-button"`.
- [browser] Ana, `/budgets?month=2026-11`:
  - `mousedown` on `[data-testid="budgets-set-button"]` → while held, `getComputedStyle([data-testid="budgets-set-button-face"]).transform` is `matrix(1, 0, 0, 1, 0, 4)` (read after 120 ms); after `mouseup` and 400 ms it is `none` or `matrix(1, 0, 0, 1, 0, 0)`. Close any sheet that opens.
  - Press Tab once (to set keyboard modality), then call `element.focus()` on `[data-testid="budgets-set-button"]`: its computed `outline` is `3px solid rgb(91, 61, 245)` and `outline-offset` is `2px`.
- [component] `components/primitives.test.tsx` and all other existing tests pass. Updated non-locked expectations (for example Button height 52 → 56) are listed in the report.

**Verification:**
- New tests:
  - `apps/mobile/components/primitives.test.tsx` (extend)
  - `apps/mobile/components/TransactionForm.test.tsx` (extend: error haptic)
- Fixture: none.
- dev-browser flow: log in as Ana → `/budgets?month=2026-11` → mousedown on `budgets-set-button` → read the face transform → mouseup → read it again → Tab → focus the button → read outline and outline-offset.
- Regression risk: every screen uses these primitives. Buttons get taller (52 → 56), which may push footers.

---

### UI-002b: Toast tones, actions and queue

**Description:** As a user, I want messages that tell me at a glance whether something worked, let me undo a mistake, and never cover each other, so that feedback is clear.

**Acceptance Criteria:**
- [component] `useToast()` still accepts a plain string (`toast("Budget saved")`) and also an object `{message, tone?: "neutral"|"success"|"danger", action?: {label, onPress}, duration?}`. All about 20 existing string call sites keep working unchanged (`npm run types` passes with no call-site edits).
- [component] A string matching the existing success regex gets tone `success` and the check icon (`testID="toast-icon-success"`) in `toastSuccessIcon` (light `#12B886`). A `tone: "danger"` toast renders `testID="toast-icon-danger"` in `toastDangerIcon` (light `#FF4D5E`).
- [component] `duration` defaults to 3000, or 5000 when `action` is set.
- [component] Two toasts fired together show one at a time in FIFO order: at 0 ms only the first message is rendered; at 3000 ms (fake timers) the first is gone and the second is rendered.
- [component] With an action: the action button has `accessibilityRole="button"`, the given label, text colour `toastAction` (light `#C4B5FD`), and `minHeight` 48. Pressing it calls `action.onPress` once and dismisses the toast.
- [component] With motion off, the toast enters and exits with opacity only (no `translateY` in its animated style); with `MotionOverride value={true}` it enters with translateY 16 → 0.
- [browser] Ana, `/budgets?month=2026-11` → `Set a budget` → `Groceries` → `300` → `Save budget` → `[role="alert"]` or the toast element containing `Budget saved` exists and a `[data-testid="toast-icon-success"]` exists inside it. Re-seed afterwards.

**Verification:**
- New tests: `apps/mobile/components/Toast.test.tsx`.
- Fixture: none.
- dev-browser flow: as in the `[browser]` criterion.
- Regression risk: the Toast API is used by about 20 call sites, so the string form must keep working unchanged.

---

### UI-003: App logo ("Line M") on icon, adaptive icon, favicon, splash and in-app mark

**Description:** As a user, I want a recognisable app icon and logo that matches the app's colours, so that I can find the app and trust that it is a real product.

**Acceptance Criteria:**
- [component] `apps/mobile/assets/brand/` contains the SVG source files built exactly as §8.7:
  - `logo-full.svg`
  - `logo-foreground.svg`
  - `logo-monochrome.svg`
  - `logo-small.svg`
  - `splash.svg`

  A Jest test reads each file as text and asserts the element list in §8.7. For example, `logo-full.svg` contains `d="M290 720 V340 L512 560 L734 340 V720"`, `stroke-width="112"`, the gradient stops `#6366F1`, `#8B5CF6`, `#22D3EE` and `<circle id="logo-dot" cx="734" cy="340" r="56" fill="#22D3EE"/>`.
- [component] Safe zone: the same test parses every path vertex (plus half the stroke width) and every `circle` in `logo-foreground.svg` and `logo-monochrome.svg` and asserts each farthest point lies within 313 px of (512, 512) (66/108 × 1024 / 2). The bottom-left cap of the M is at 270.1 px.
- [component] `npm run icons -w apps/mobile` renders the PNGs in place into `apps/mobile/assets/`, per the §8.7 mapping table. A Jest test reads the PNG IHDR bytes and asserts:
  - `icon.png` is 1024×1024 with colour type 2 (RGB, no alpha)
  - `android-icon-foreground.png` is 1024×1024 with colour type 6 (RGBA)
  - `android-icon-background.png` is 1024×1024 with colour type 2
  - `android-icon-monochrome.png` is 1024×1024 with colour type 6
  - `favicon.png` is 48×48
  - `splash-icon.png` is 1024×1024 with colour type 6
- [component] No placeholder remains: the same test runs `git hash-object` on each of the six files and asserts none equals its Expo placeholder blob: `android-icon-background.png` `5ffefc5b`, `android-icon-foreground.png` `3a9e5016`, `android-icon-monochrome.png` `77484ebd`, `favicon.png` `408bd746`, `icon.png` `7165a53c`, `splash-icon.png` `03d6f6b6` (prefixes of the HEAD 4c1abca blobs). `ls apps/mobile/assets/*.png` lists exactly those six names and no others.
- [component] Running `npm run icons -w apps/mobile` twice in a row leaves `git status --porcelain apps/mobile/assets` unchanged by the second run, so rendering is deterministic. Checked in the story report with command output.
- [component] `app.json` (a Jest test reads it and asserts):
  - `expo.icon` = `"./assets/icon.png"`
  - `expo.android.adaptiveIcon.backgroundColor` = `"#0B1020"` (was `#E6F4FE`)
  - `foregroundImage`, `backgroundImage` and `monochromeImage` = `"./assets/android-icon-foreground.png"`, `"./assets/android-icon-background.png"` and `"./assets/android-icon-monochrome.png"`
  - `expo.web.favicon` = `"./assets/favicon.png"`
  - `plugins` contains `["expo-splash-screen", {"image": "./assets/splash-icon.png", "imageWidth": 200, "resizeMode": "contain", "backgroundColor": "#0B1020", "dark": {"backgroundColor": "#0B1020"}}]`
  - every string value in `app.json` that ends in `.png` points to a file that exists.
- [component] `components/brand/Logo.tsx` exports `Logo{size=64, variant: "full"|"mark" = "full", decorative?: boolean}`. It renders an `Svg` with `testID="app-logo"`.
  - `variant="full"` uses `logo-full` geometry at size ≥ 48 and `logo-small` below; `size={32}` renders an `Svg` with `viewBox="0 0 48 48"`, `size={72}` one with `viewBox="0 0 1024 1024"`; both render `testID="logo-m"` with the gradient stroke.
  - `variant="mark"` always uses `logo-small` geometry without the background rect, at any size (no `testID="logo-bg"` element).
  - Without `decorative`: `accessibilityRole="image"`, `accessibilityLabel="Money Tracker"`.
  - With `decorative`: `accessible={false}`, `importantForAccessibility="no-hide-descendants"`, no label. Both cases are tested.
- [component] `AppMark` is deleted. `AuthScreen` renders `<Logo size={72} />` (not decorative; `getByLabelText("Money Tracker")` succeeds). `grep -rn "AppMark" apps/mobile --include=*.ts --include=*.tsx` (excluding `node_modules`) returns no matches.
- [component] The Home top bar renders `<Logo size={28} variant="mark" decorative />` left of the greeting (`testID="app-logo"` present on `/` in `app/(tabs)/index.test.tsx`; `queryByLabelText("Money Tracker")` returns null on Home).
- [component] Dependencies: `npx expo install --check`, `npx expo-doctor` and `npm run export:web -w apps/mobile` pass after adding `expo-splash-screen` and `@resvg/resvg-js`. If `@resvg/resvg-js` fails to install, the PNGs are committed by hand (§11 Q13), the determinism criterion is reported NOT RUN with the reason, and every other criterion still applies.
- [browser] `/login` (logged out):
  - `[data-testid="app-logo"] svg` has a bounding box of 72×72 CSS px;
  - in that svg, a `path` has `d` starting `M290 720` and a `stop` has `stop-color` `#22D3EE` (the gradient M);
  - `document.querySelector('link[rel~="icon"]').href` ends with `favicon.png` (or the hashed equivalent), and fetching it returns 200 with `content-type: image/png`.
- [android] Install a dev build. The launcher shows the navy adaptive icon with the gradient M inside the safe circle. Themed-icon mode shows the white M. Cold start shows the navy `#0B1020` splash with the M. **NOT RUN: no emulator on this machine.**

**Verification:**
- New tests:
  - `apps/mobile/components/brand/Logo.test.tsx`
  - `apps/mobile/assets/brand/brand-assets.test.ts` (SVG text, safe zone, PNG IHDR, blob hashes and `app.json` checks)
  - `apps/mobile/components/AuthScreen.test.tsx`
- Fixture: none.
- dev-browser flow: log out → `/login` → measure `[data-testid=app-logo] svg` → read circle and rect fills → read the favicon link → fetch it. Screenshots of `/login` light and dark are attached for the user.
- Regression risk: `expo-splash-screen` changes native config and needs a new dev build or APK (not OTA). The `login-persists.yaml` Maestro flow asserts `Log in to Money Tracker`, which is unchanged. The APK workflow must still build.

---

### UI-004: AI mark ("Bot Buddy") replacing every sparkles glyph

**Description:** As a user, I want AI features to have one distinctive, living mark that shows when AI is thinking and when it is done, so that I can tell AI output from my own data at a glance.

**Acceptance Criteria:**
- [component] `components/brand/AiMark.tsx` exports `AiMark{size=20, state: "idle"|"thinking"|"done" = "idle", decorative?: boolean, onDoneSettled?}`, built exactly as §8.8. Its root has `testID="ai-mark"` and contains one state marker element `testID="ai-mark-{state}"` (`ai-mark-idle`, `ai-mark-thinking` or `ai-mark-done`).
  - Not decorative: idle → `accessibilityRole="image"`, label `AI`; thinking → `accessibilityRole="progressbar"`, label `Thinking`; done → `accessibilityRole="image"`, label `Done`.
  - Decorative: `accessible={false}`, `importantForAccessibility="no-hide-descendants"`, no role or label.
- [component] Small size: at `size ≤ 18` AiMark uses the small geometry in §8.8 (no antenna, no lip, larger visor and eyes). `size={14}` renders no `ai-mark-antenna` and exactly 2 `ai-mark-eye`; `size={28}` renders `ai-mark-antenna`, `ai-mark-antenna-ball`, `ai-mark-head`, `ai-mark-visor` and 2 `ai-mark-eye`.
- [component] With `MotionOverride value={true}` and `state="thinking"` (size 28), `withRepeat` is called for the eye slide (duration 900), the antenna pulse (1000) and the head bob (600). With motion off (default under Jest), `withRepeat` is not called and the eyes render at x 16 and 27.
- [component] `state="done"` with motion on and fake timers calls `onDoneSettled` once after 1200 ms + 220 ms = 1420 ms. With motion off it calls `onDoneSettled` after 0 ms and renders `testID="ai-mark-check"` (the happy eyes) at once, with no `ai-mark-eye`, and the antenna ball fill is `#34E0A1`.
- [component] Slots for art: `IconButton`, `QuickAction`, `SettingRow` and `Badge` accept `art?: ReactNode` in place of `icon` (exactly one of the two is given; `art` renders inside the same icon slot), and `EmptyState` gains `art?: ReactNode` in this story, rendered in place of the icon circle. Each has a component test that `art={<AiMark />}` renders `ai-mark` and no Ionicon.
- [component] Every sparkles use is replaced. Each file's test asserts `ai-mark` is present in that state. This table is the single source of truth (13 glyphs + the default variant):

  | File (current line) | Replacement | Decorative? |
  |---|---|---|
  | `app/(tabs)/index.tsx:76` header IconButton "Insights" | `IconButton art={<AiMark size={22} decorative />}`, label `Insights` unchanged | yes |
  | `app/(tabs)/index.tsx:131` QuickAction, label `See insights` | `QuickAction art={<AiMark size={28} decorative />}` | yes |
  | `app/(tabs)/settings.tsx:111` Smart import row (tone styles :31-35) | `SettingRow art={<AiMark size={20} decorative />}` in the row's icon tile | yes |
  | `app/smart-import.tsx:170` doc-line Badge | `Badge tone="ai" art={<AiMark size={14} decorative />}` | yes |
  | `app/smart-import.tsx:189` "Detected" Badge | `Badge tone="ai" art={<AiMark size={14} decorative />}` | yes |
  | `components/ai/AiConsent.tsx:22` | `AiMark size={24} decorative` (heading text follows) | yes |
  | `components/insights/InsightsCard.tsx:17` | `AiMark size={18} decorative` | yes |
  | `app/insights.tsx:137` Ask answer avatar | `AiMark size={28}` in a 36 px `aiSoft` circle | no (label `AI`) |
  | `app/insights.tsx:398`, `:412`, `:419` EmptyState icons | `EmptyState art={<AiMark size={56} />}` | no (label `AI`) |
  | `app/insights.tsx:446` summary card head | `AiMark size={20} decorative` + Badge `AI` | yes |
  | `components/motion/Thinking.tsx:56` glyph | `variant="ai"` renders `AiMark state="thinking"` | see below |
  | `Thinking` default variant `variant = "sparkles"` (`Thinking.tsx:31`; check at `:36`), used implicitly at `app/smart-import.tsx:92` (`Reading your file…`), `app/insights.tsx:431` and `components/insights/InsightsCard.tsx:78` (`Looking at your month…`) | default becomes `"ai"`, rendering `AiMark state="thinking"` | see below |

- [component] `Thinking` keeps its outer wrapper with `accessibilityRole="progressbar"` and `accessibilityLabel={label ?? "Working"}` (existing label assertions unchanged). Inside it, the AiMark is `decorative` when `label` is given, and not decorative (label `Thinking`) when it is not. `Thinking`'s variants are `"ai" | "dots"`. `variant="sparkles"` no longer type-checks (`npm run types` passes).
- [component] Badge `ai` announces once: `<Badge tone="ai" label="AI" art={<AiMark size={14} decorative />} />` renders `getAllByText("AI")` of length 1 and `queryAllByLabelText("AI")` of length 0.
- [component] Text cleanup: the `InsightsCard.test.tsx:37` test title becomes `"Home shows no insights card, AI mark, Upload or Insights when AI is off"`, and the `Thinking.tsx:28` doc comment says `AiMark` instead of `sparkles`.
- [component] `grep -rn "sparkles" apps/mobile/app apps/mobile/components apps/mobile/lib` returns 0 matches. ESLint `no-restricted-syntax` (root `eslint.config.mjs`) rejects the string literal `"sparkles"` in `apps/mobile/{app,components,lib}/**` with the message `Use <AiMark /> for AI`; adding `const x = "sparkles";` to `app/insights.tsx` fails lint with that message.
- [component] `insights.test.tsx`:
  - with a pending insight (mock `GET /api/insights` → `{status:"pending"}`): `within(getByTestId("insights-thinking")).getByTestId("ai-mark-thinking")` exists, and `getByRole("progressbar", {name: "Looking at your month…"})` exists;
  - with a ready insight: `within(getByTestId("insights-summary")).getByTestId("ai-mark-idle")` exists.
- [component] `smart-import.test.tsx`: in the analysing state, `within(getByTestId("smart-import-analysing")).getByTestId("ai-mark-thinking")` exists and `getByRole("progressbar", {name: "Reading your file…"})` exists.
- [component] Dependencies: `npx expo install --check`, `npx expo-doctor` and `npm run export:web -w apps/mobile` pass after adding `react-native-svg` (if UI-003 did not already add it).
- [browser] Start the API with `AI_PROVIDER=mock` (dev mock delays 1500 ms, `server.ts` `delayMs: 1_500`). Run `npm run seed:dev -- --reset` first so no insight is cached. Ana, `/insights?month=2026-11` (Allow consent if shown):
  - while pending, `[role="progressbar"] [data-testid="ai-mark-thinking"]` exists;
  - read the computed `transform` of the first `[data-testid="ai-mark-eye"]` inside it twice, 400 ms apart: the values differ;
  - when ready, `[data-testid="insights-summary"] [data-testid="ai-mark"]` exists, and no element on the page has text or `aria-label` equal to `sparkles`.

**Verification:**
- New tests:
  - `apps/mobile/components/brand/AiMark.test.tsx`
  - `apps/mobile/components/motion/Thinking.test.tsx`
- Extended tests:
  - `insights.test.tsx`
  - `smart-import.test.tsx`
  - `components/insights/InsightsCard.test.tsx`
  - `app/(tabs)/index.test.tsx`
  - `components/primitives.test.tsx` (art slots)
- Fixture: mock AI provider (`MockAiProvider`) on the local API; the existing `mockFetch` routes in tests.
- dev-browser flow: `npm run seed:dev -- --reset` → start the API with `AI_PROVIDER=mock` → log in as Ana → `/insights?month=2026-11` → Allow consent if shown → assert the thinking mark and node movement → wait for the summary → assert the idle mark. Screenshots of the Home top bar, the Insights summary and the Smart import analysing step are attached.
- Regression risk: the reanimated mock needs `useAnimatedProps`. AI screens' existing assertions on `Thinking` labels must keep passing. The SVG gradient ids must be unique per instance (use `useId`) or multiple marks on one web page share a gradient.

---

### UI-005: Clink mascot, empty, success and error states

**Description:** As a user, I want friendly illustrated states instead of grey icon circles, so that empty and error screens feel encouraging rather than broken.

**Acceptance Criteria:**
- [component] `components/brand/Clink.tsx` exports `Clink{mood: "idle"|"cheer"|"sleepy"|"oops"|"worried", size=160}`, built exactly as §8.9. It renders `testID="clink-{mood}"` and is decorative (`accessible={false}`, `importantForAccessibility="no-hide-descendants"`). The body ellipse has `testID="clink-body"`. Each mood renders its distinguishing element:
  - `clink-eyes-arc` for cheer
  - `clink-eyes-line` for sleepy
  - `clink-eyes-x` for oops
  - `clink-brows` for worried
  - `clink-mouth-smile` for idle
- [component] Ink: in light and dark (render under a mocked `useScheme` → `"dark"`), every feature stroke and fill (eyes, mouth, "z") uses `clinkInk` `#111418`. `clink-body` has no `stroke` prop and its `fill` references a RadialGradient whose first stop is `#FFE27A`.
- [component] With motion off, no `withRepeat` call is made for any mood. With `MotionOverride value={true}`:
  - `idle` calls `withRepeat` for breathe (2400 ms);
  - `sleepy` calls it for the "z" rise (1800 ms);
  - `cheer` calls `withSpring` with `springs.bounce` once;
  - `oops` and `worried` call no `withRepeat` (they animate once).
- [component] `EmptyState` gains `mood` (default `"sleepy"`). The `art` prop from UI-004 still overrides the mascot. It renders `Clink` at 160 (120 when the window width is < 360), the message in `title2`, the hint in `body` `muted`, and the action as a primary `Button`. The existing `message`, `hint`, `action` and `onAction` props and texts are unchanged.
  - Test 1: `<EmptyState message="No budgets yet" action="Set a budget" onAction={jest.fn()} />` renders `clink-sleepy`, the text `No budgets yet`, and exactly one `getByRole("button", {name: "Set a budget"})`.
  - Test 2: `<EmptyState message="No budgets yet" action="Set a budget" />` (no `onAction`) renders no button.
- [component] `InlineRetry{what}` renders `Clink mood="oops" size={96}`, the text `Couldn't load {what}.` (unchanged copy) and a `Retry` button.
- [component] `SuccessCheck` is kept for compact confirmations. The signup "Check your email", forgot-password "sent" and reset-password "Password changed" states render `Clink mood="cheer" size={120}` above the existing copy. Tests in `(auth)/signup.test.tsx` and `(auth)/forgot-password.test.tsx` assert `clink-cheer` and the existing texts.
- [component] With `GET /api/budgets?month=2026-11` mocked to `{items:[]}`, `budgets.tsx` renders `clink-sleepy` and the existing copy `No budgets yet` / `Pick a category and how much you want to spend on it each month.`
- [component] Every screen state uses the §8.9 state-to-mood table; for each row that names a screen, that screen's test asserts the `clink-{mood}` testID (or `ai-mark` for AI unavailable).
- [browser] Ana, `/transactions?month=2026-11&q=zzzz`:
  - text `No transactions match "zzzz"` is present, `[data-testid="clink-sleepy"]` is present, and a button `Clear search` is present;
  - click `Clear search` → exactly 20 `[data-testid="transaction-row"]`.
- [browser] Stop the API → `/budgets?month=2026-11` → `[data-testid="clink-oops"]` and text `Couldn't load budgets.` → restart the API → click `Retry` → exactly 2 `[data-testid="budget-row"]`. In that oops state, read the `stroke` attribute of `[data-testid="clink-body"]`: `#111418` in light; repeat with emulated dark: `#FFFDF7`; the eye elements' `fill` is `#111418` in both.

**Verification:**
- New tests:
  - `apps/mobile/components/brand/Clink.test.tsx`
  - `apps/mobile/components/States.test.tsx`
  - `apps/mobile/app/(tabs)/budgets.test.tsx`
- Extended tests: `(auth)/signup.test.tsx` and `(auth)/forgot-password.test.tsx`.
- Fixture: dev seed (Ana); `mockFetch` empty responses in component tests.
- dev-browser flow: Ana → `/transactions?month=2026-11&q=zzzz` → assert mascot and copy → Clear search → 20 rows → stop the API → `/budgets?month=2026-11` → assert `clink-oops`, copy and stroke colours (light, then dark) → restart the API → Retry → 2 `budget-row`. Screenshots of the three moods are attached.
- Regression risk: EmptyState is used on about 12 screens. The unique `Add transaction` button on the empty Home must stay unique (ui-v2 §1.1). Mascot SVG size on web must not overflow at 320 px width.

---

### UI-006: Tab bar and navigation feel

**Description:** As a user, I want the tab bar and screen transitions to feel bouncy and clear, so that moving around the app is satisfying and I always know where I am.

**Acceptance Criteria:**
- [component] `(tabs)/_layout.tsx` keeps exactly five tabs titled `Home`, `Transactions`, `Budgets`, `Accounts`, `Settings`.
- [component] The tab bar style is `minHeight` 64 + bottom inset, `backgroundColor` `surface`, `borderTopWidth` 2, `borderTopColor` `outline`, with no elevation or shadow.
- [component] `TabIcon` for the focused tab renders a pill (`testID="tab-pill-{name}"`) 56×32, radius 16, background `primarySoft` `#E9E4FF`, holding a filled Ionicon at 26 in `#5B3DF5`. The label is Nunito ExtraBold 11 in `primaryText`. An unfocused tab renders **no** `tab-pill-*` element, an outline icon in `muted` `#5E5A85`, and a label in Nunito Bold 11.
- [component] Pressing an unfocused tab calls `Haptics.selectionAsync` once. With `MotionOverride value={true}` the icon scale runs `withSequence(withSpring(1.18, springs.bounce), withSpring(1, springs.bounce))`.
- [component] In `app/_layout.tsx`, rendered inside `<MotionOverride value={true}>`, the mocked `Stack.Screen` receives:
  - for modal routes `add-account`, `transaction/new`, `transaction/[id]`, `import`, `smart-import` and `delete-account`: `presentation: "modal"` and `animation: "slide_from_bottom"`;
  - for pushed routes `categories`, `recurring`, `settings/banks` and `insights`: `animation: "slide_from_right"`.
- [component] Rendered with no override (motion off), every `Stack.Screen` receives `animation: "fade"` and `animationDuration: 150` (modals keep `presentation: "modal"`).
- [component] Pushed screens (`categories`, `recurring`, `settings/banks`) render the in-body title with `accessibilityRole="header"` in type `title1`, and a 2 px `outline` divider appears under the header once the scroll offset is > 8 (`testID="header-divider"` present after `fireEvent.scroll` with `contentOffset.y = 20`, absent at 0).
- [browser] At 390×844, click each of the five tab labels in turn. After each click, `document.querySelectorAll('[data-testid^="tab-pill-"]').length === 1`, that pill's testID matches the clicked tab, and its computed background is `rgb(233, 228, 255)`.
- [browser] Deep link: `/settings/banks?connected=1` lands on the Banks screen (its header text `Banks` is visible).
- [android] Opening `transaction/new` from the Transactions FAB slides the modal in from the bottom; Maestro `login-persists.yaml` and `bank-connect.yaml` pass unchanged (tab labels `Home` and `Settings` still tappable). **NOT RUN: no emulator.** (react-native-screens has no stack animations on web, so there is no web check of the slide.)

**Verification:**
- New tests:
  - `apps/mobile/app/(tabs)/_layout.test.tsx`
  - `apps/mobile/app/_layout.test.tsx` (extend: screen options with and without `MotionOverride`)
  - `apps/mobile/app/categories.test.tsx` (header divider)
- Fixture: none.
- dev-browser flow: Ana → click Home, Transactions, Budgets, Accounts, Settings → count and read the pill each time → open `/settings/banks?connected=1`.
- Regression risk: the Maestro flows depend on tab labels. Screen option changes can break deep links.

---

### UI-015: Settings: haptics and reduce motion

**Description:** As a user, I want to turn off vibrations and reduce animation inside the app, so that the playful UI fits my accessibility needs.

**Acceptance Criteria:**
- [component] `lib/prefs.ts` stores `{haptics: boolean, reduceMotion: boolean}`, defaulting to `{haptics:true, reduceMotion:false}`.
  - On native it persists the JSON under the key `prefs.v1` in `expo-secure-store`. On web it uses `localStorage`, with every read and write in try/catch.
  - It exposes `loadPrefs()`, `usePrefs()` and `setPref(key, value)`.
  - Test: `setPref("reduceMotion", true)` followed by a fresh `loadPrefs()` returns `reduceMotion: true` (secure-store mock). A corrupted stored value (`"{"`) loads the defaults. On web, a `localStorage.getItem` that throws loads the defaults without crashing.
- [component] Settings renders a new first section `Motion and haptics` with two rows, each a `ThemedSwitch` (UI-002 spec):
  - `Haptics` (`getByRole("switch", {name: "Haptics"})`, on by default)
  - `Reduce motion` (`getByRole("switch", {name: "Reduce motion"})`, off by default)
- [component] With the `Haptics` switch off, `haptics.selection()` and every other haptic call `expo-haptics` zero times. Test: toggle off → press a `Button` → `Haptics.selectionAsync` was not called.
- [component] With `Reduce motion` on, `useMotionEnabled()` returns false even when the OS setting is off. Test: render a hook probe with OS reduced motion mocked to false and the pref true; the hook returns false.
- [component] The switches' `trackColor` is `{true: "#5B3DF5", false: "#8F89B8"}` and `thumbColor` `#FFFFFF` in light.
- [component] The existing groups `Money`, `Import and banks`, `Your data` (web only) and `Account` keep their rows and order after `Motion and haptics`. Each SettingRow icon tile is 36×36, radius 12, with the tone's soft background (`primarySoft`, `dangerSoft`, `aiSoft`).
- [browser] Install a MutationObserver (characterData + childList + subtree on `document.body`) that records every distinct text value of `[data-testid="home-spent"]`:
  - With `Reduce motion` on (toggled in `/settings`), navigate to `/?month=2026-11`: the recorded list is exactly `["Spent €1,200.30"]`.
  - With `Reduce motion` off (and no OS reduced motion), the same navigation records more than 1 value, the last being `Spent €1,200.30`.
  - Reload after toggling it on: the `Reduce motion` switch is still `aria-checked="true"`. Toggle it back off at the end.

**Verification:**
- New tests:
  - `apps/mobile/lib/prefs.test.ts`
  - `apps/mobile/app/(tabs)/settings.test.tsx`
  - `apps/mobile/lib/motion.test.ts` (extend)
- Fixture: none (local prefs only).
- dev-browser flow: Ana → `/settings` → Reduce motion on → reload → assert still on → install observer → `/?month=2026-11` → assert one value → `/settings` → off → observer → `/?month=2026-11` → assert > 1 value.
- Regression risk: `lib/motion.ts` is used by every animated component; the pref must not cause a render loop.

---

### UI-007: Logging streak (API route, chip and sheet) (conditional on §11 Q0)

**Description:** As a user, I want to see how many days in a row I have logged my spending, so that I build the habit of keeping my money tracker up to date.

**Acceptance Criteria:**
- [unit] `currentStreak(loggedDates: string[], today: string): number` in `packages/core/src/streak.ts`:
  - `(["2026-11-18","2026-11-19","2026-11-20"], "2026-11-20")` → 3
  - the same dates with today `"2026-11-21"` → 3 (today not logged yet)
  - the same dates with today `"2026-11-22"` → 0
  - `([], "2026-11-20")` → 0
  - `(["2026-11-20","2026-11-18","2026-11-20","2026-11-19"], "2026-11-20")` → 3 (unsorted, duplicates)
  - `(["2026-11-17","2026-11-19","2026-11-20"], "2026-11-20")` → 2 (gap)
- [unit] `STREAK_MILESTONES` equals `[3, 7, 14, 30, 60, 100, 365]`. `crossedMilestone(prev, next)` returns 3 for `(2, 3)`, null for `(3, 3)`, null for `(3, 4)` and 7 for `(6, 7)`.
- [api] `GET /api/streak` with no session returns 401 `{"error":"Unauthorized"}`.
- [api] `GET /api/streak?tz=Mars/Base` returns 422 `{"error":"Unknown time zone"}`. Valid zones are those in `Intl.supportedValuesOf("timeZone")` plus `UTC`.
- [api] Test clock: `startSeeded({ now: () => new Date("2026-11-20T12:00:00Z") })` passes `now` through `createTestApp` to `createApp(deps)` (`AppDeps.now?: () => Date`, defaulting to `() => new Date()`). Existing callers of `startSeeded()` and `createTestApp` work unchanged. The test DB handle is `e.t.db`.
- [api] Streak scenario at clock `2026-11-20T12:00:00Z`. With `e.t.db`:
  - set every one of Ana's 24 transactions' `created_at` to `2026-11-01T09:00:00Z`;
  - then set `created_at` on Ana's rows by description: `Uber` → `2026-11-18T08:00:00Z`, `Mercator` dated 2026-11-19 → `2026-11-19T08:00:00Z`, `Market stall` → `2026-11-20T08:00:00Z`, `Trgovina z zelo dolgim…` → `2026-11-16T23:30:00Z`.

  Then:
  - `GET /api/streak?tz=Europe/Ljubljana` returns 200 with exactly this body (16 Nov 23:30Z is 17 Nov in Ljubljana):
    ```json
    {"current":4,"todayLogged":true,"today":"2026-11-20","days":[
      {"date":"2026-11-14","logged":false},{"date":"2026-11-15","logged":false},
      {"date":"2026-11-16","logged":false},{"date":"2026-11-17","logged":true},
      {"date":"2026-11-18","logged":true},{"date":"2026-11-19","logged":true},
      {"date":"2026-11-20","logged":true}]}
    ```
  - `GET /api/streak?tz=UTC` returns `current` 3, and the `days` items for `2026-11-16` and `2026-11-17` have `logged` `true` and `false`.
  - `GET /api/streak` (no tz) equals the `tz=UTC` response.
- [api] Same setup with the clock at `2026-11-21T12:00:00Z`: `tz=Europe/Ljubljana` returns `current` 4 and `todayLogged` false. With the clock at `2026-11-22T12:00:00Z`: `current` 0.
- [api] Same setup with the clock at `2026-11-20T12:00:00Z`, plus `UPDATE transactions SET source='bank'` on the `Market stall` row: `tz=Europe/Ljubljana` returns `current` 3 and `todayLogged` false. Bank-synced rows don't count. Rows with `source` in `manual`, `csv` and `smart` do.
- [api] A row with `created_at` after the app clock (`2026-11-25T08:00:00Z`) is ignored: `current` stays 4 at clock `2026-11-20T12:00:00Z`.
- [api] Isolation: after setting all of Bor's 5 transactions' `created_at` to `2026-11-20T08:00:00Z` and Ana's as in the first scenario, Ana's `current` is still 4. Bor's `GET /api/streak?tz=Europe/Ljubljana` returns `current` 1 and never counts Ana's rows.
- [component] Fixture `STREAK_DAYS` = the 7-item `days` array above (same values). `StreakChip` on Home (`testID="streak-chip"`) with `GET /api/streak` mocked to `{current:4, todayLogged:true, today:"2026-11-20", days:STREAK_DAYS}`:
  - shows the text `4`;
  - has `accessibilityRole="button"` and the label `4-day streak`;
  - `getByTestId("streak-chip-face")` has `backgroundColor` `#FFC21A`, and `testID="streak-coin"` (the `StreakCoin` glyph, §8.6) is rendered with `variant="solid"`.

  With `{current:4, todayLogged:false, …}` the face is `goldSoft` `#FFF3CC`, `streak-coin` has `variant="outline"`, and the label is `4-day streak, log something today to keep it`. With `{current:0, …}` the text is `0` and the label is `Start a streak`. The chip has `hitSlop` `{top:5, bottom:4}` and is not rendered until data arrives (no loading placeholder).
- [component] The request includes `tz` equal to `Intl.DateTimeFormat().resolvedOptions().timeZone`. `mockFetch` records a call with path `/api/streak?tz=Europe/Ljubljana` when the resolved zone is mocked to that value.
- [component] Pressing the chip opens BottomSheet `Your streak` (`testID="streak-sheet"`). With `STREAK_DAYS` it contains 7 `streak-day` circles whose accessibility labels are, in order, `Sat 14 Nov, not logged`, `Sun 15 Nov, not logged`, `Mon 16 Nov, not logged`, `Tue 17 Nov, logged`, `Wed 18 Nov, logged`, `Thu 19 Nov, logged`, `Fri 20 Nov, logged`. The last circle also has `testID="streak-day-today"`. The body copy is:
  - `{n}-day streak. Log one transaction a day to keep it going.` when today is logged;
  - `Log something today to keep your {n}-day streak.` when it isn't and n > 0;
  - `Log a transaction today to start a streak.` when n = 0.
- [component] When `GET /api/streak` fails (500), the chip is not rendered and Home renders all other sections. No error is shown for the streak, because it is decorative.
- [browser] After `npm run seed:dev -- --reset` (all seeded rows have `created_at` = now), Ana's `/` shows `[data-testid="streak-chip"]` with text `1`. Clicking it opens `Your streak` with `1-day streak. Log one transaction a day to keep it going.` and 7 `[data-testid^="streak-day"]` circles. The `GET /api/streak?tz=…` request returns 200.

**Verification:**
- New tests:
  - `packages/core/src/streak.test.ts`
  - `apps/api/test/streak.test.ts`
  - `apps/mobile/components/home/StreakChip.test.tsx`
  - `apps/mobile/components/home/StreakSheet.test.tsx`
  - `apps/mobile/components/brand/StreakCoin.test.tsx`
- Fixture: §12 seed via `startSeeded({ now })`. `created_at` and `source` are adjusted inside the test with `e.t.db` (test-only, never in the seed). `STREAK_DAYS` shared between the API expectation and the component mocks.
- dev-browser flow: `npm run seed:dev -- --reset` → Ana → `/` → assert chip `1` → click → assert the sheet copy and 7 circles → close.
- Regression risk: the app factory signature (adding `now`) is used by every API test helper, so it must default. The route must sit behind the session middleware (`authed`). Performance: the query is bounded to the last 400 days of `created_at` for the user.

---

### UI-008: Home redesign with budget health ring

**Description:** As a user, I want Home to show at a glance how my month is going and whether my budgets are on track, with chunky quick actions, so that checking my money is quick and a little fun.

**Acceptance Criteria:**
- [unit] `budgetHealth({spent, budget, day, daysInMonth})` in `packages/core/src/budget-health.ts` evaluates in this order:
  1. return `"over"` if `spent > budget`;
  2. else return `"on-track"` if `spent*100/budget ≤ day*100/daysInMonth + 5`;
  3. else return `"watch"`.

  Cases:
  - `(24000, 30000, 30, 30)` → on-track
  - `(24000, 30000, 10, 30)` → watch
  - `(7600, 6000, 30, 30)` → over
  - `(6100, 6000, 30, 30)` → over (101.7 ≤ 105, but over wins)
  - `(6000, 6000, 30, 30)` → on-track
  - `(0, 6000, 1, 30)` → on-track
- [unit] `healthSummary(items)` returns `{onTrack, total, tone}`, where `tone` is `"mint"` if all are on track, `"gold"` if any is watch and none is over, and `"coral"` if any is over. `healthSummary([{spent:24000,budget:30000,day:30,daysInMonth:30},{spent:7600,budget:6000,day:30,daysInMonth:30}])` → `{onTrack:1,total:2,tone:"coral"}`. `healthSummary([])` → `{onTrack:0,total:0,tone:"mint"}`.
- [unit] `sortByHealth(items)` orders over first, then watch, then on-track, then by name (`localeCompare`). Test with 5 items of mixed health.
- [component] Home section order (by testID or text, top to bottom):
  1. top bar: `app-logo` (decorative), greeting, `streak-chip` (if §11 Q0 = yes), Insights `IconButton` with `ai-mark`
  2. `MonthSwitcher`
  3. optional `Banner`
  4. hero card `home-hero`
  5. quick actions `home-quick-actions`
  6. `health-ring` card (only when budgets exist)
  7. `insights-card` (AI only)
  8. `Where it went`
  9. `Last 6 months`
- [component] With Ana's November data mocked (`GET /api/summary?month=2026-11` and `GET /api/budgets?month=2026-11` from the seed numbers), the hero card contains the single text nodes `Spent €1,200.30`, `Income €2,500.00` and `Net +€1,299.70` (unchanged, locked). The hero has a 6 px `primary` lip (`testID="home-hero-lip"`, `backgroundColor` `#5B3DF5`).
- [component] Quick actions are 3 chunky tiles. `getAllByTestId("quick-action")` has length 3 with accessibility labels:
  - AI on: `["New transaction","Upload a statement or receipt","See insights"]` (visible labels stay `New`, `Upload`, `Insights`; the `See insights` tile holds a decorative `AiMark`);
  - AI off: `["New transaction","Import CSV","Budgets"]`.

  Each tile is `minHeight` 96 with a 48 px icon tile and lip 4; its label is Nunito ExtraBold 13 with `numberOfLines={2}`, `adjustsFontSizeToFit` and `minimumFontScale={0.85}`. The `New transaction` tile has a Grape face; the others a `surface` face. The empty Home still has exactly one button named `Add transaction` (`getByRole` succeeds).
- [component] `HealthRing` (`testID="health-ring"`) for Ana in November:
  - centre text `1 of 2` and caption `budgets on track`;
  - accessibility label `1 of 2 budgets on track`;
  - the fill arc (`testID="health-ring-fill"`) stroke is `fillOver` `#E0283A` with `strokeDasharray`/`strokeDashoffset` showing 50%;
  - a side list with 2 rows in `sortByHealth` order: `Eating out` (dot `#E0283A`, word `Over` in `danger` `#C62828`), then `Groceries` (dot `#0B8F68`, word `On track` in `income` `#15803D`). Names use `numberOfLines={1}`.
- [component] HealthRing overflow and sparse cases:
  - With 5 budgets mocked (2 over, 1 watch, 2 on-track), the side list renders 3 `health-row` items (over, over, watch) and a 4th row `+2 more` in `caption` `primaryText`.
  - With 1 on-track budget, the centre reads `1 of 1` and the fill stroke is `fillOk` `#0B8F68` at 100%.
- [component] Pressing `health-ring` calls `router.push({pathname:"/budgets", params:{month:"2026-11"}})`.
- [component] With `GET /api/budgets` returning `{items:[]}`, no `health-ring` is rendered and no error is shown.
- [component] With `MotionOverride value={true}`, the ring's offset animates with `withTiming` over `durations.ring` (700) and `easings.out`. With motion off it renders the final 50% value at first render.
- [component] The existing `app/(tabs)/index.test.tsx` assertions pass unchanged: the legend push call shape, `trend-month`, `category-segment` and the empty Home's unique `Add transaction`.
- [browser] Ana, `/?month=2026-11`:
  - `[data-testid="health-ring"]` contains the text `1 of 2`;
  - click `health-ring` → `location.pathname` is `/budgets`, November 2026 is selected, and the Eating out `[data-testid="budget-row"]` contains `€16.00 over`.
- [browser] Ana, `/?month=2026-10`:
  - no `[data-testid="health-ring"]` exists (Ana's budgets apply from 2026-11 onward);
  - `[data-testid="home-spent"]` text is `Spent €24.98` (October: Netflix €13.99 + Spotify €10.99, verified against `packages/core/fixtures/dev-seed.ts`).
- [browser] At 320×640, `/?month=2026-11`: for every `[data-testid="quick-action"]` label text element, `scrollHeight <= clientHeight` (no clipped label), and `document.documentElement.scrollWidth <= window.innerWidth`.

**Verification:**
- New tests:
  - `packages/core/src/budget-health.test.ts`
  - `apps/mobile/components/home/HealthRing.test.tsx`
  - `apps/mobile/app/(tabs)/index.test.tsx` (extend)
- Fixture: §12 seed (Ana November budgets Groceries €300.00 / Eating out €60.00; spent €240.00 / €76.00; October history Netflix and Spotify).
- dev-browser flow: Ana → `/?month=2026-11` → assert the ring → click the ring → assert `/budgets` `€16.00 over` → `/?month=2026-10` → assert no ring and `Spent €24.98` → resize to 320×640 → assert no clipping. Screenshots of `/?month=2026-11` in light and dark are attached.
- Regression risk:
  - Locked totals strings. Home placeholder dimming (opacity .4) while the previous month loads.
  - Ring health uses `budgetHealth`, while `BudgetRow` keeps the API's `status` (ok/warning/over at 85%) for the bar. These are different rules on purpose and must not be merged.

---

### UI-009a: Transactions: day totals, actions sheet and undoable delete

**Description:** As a user, I want to see what I spent each day and to delete or recategorise a transaction from a quick actions sheet, with an undo, so that tidying my list is fast and safe.

**Acceptance Criteria:**
- [component] Each `transaction-group` header row renders `group-header` (the existing `formatDayHeader` text, for example `2 Nov`) and, on the right, `group-total`: the sum of non-transfer amounts in the base currency, formatted signed, with `tabular-nums`. With Ana November mocked:
  - the `2 Nov` group's `group-total` text is `−€42.50`;
  - the `1 Nov` group's is `+€2,500.00`;
  - the `15 Nov` group's is `−€113.03` (USD Amazon $129.99 converted);
  - the `8 Nov` group (transfers only) renders no `group-total`.
- [component] Long-press on a `transaction-row` (`fireEvent(row, "longPress")`) calls `Haptics.impactAsync(Light)` and opens `RowActionsSheet` (`testID="row-actions"`) titled with the transaction description (`numberOfLines={1}`). It has buttons `Edit`, `Change category` and `Delete`. For a row with `source: "bank"`, `Delete` is not rendered. On web, the row's `onContextMenu` opens the same sheet.
- [component] `Change category` opens the existing `CategoryGrid` sheet `Pick a category`. Choosing `Groceries` for `Market stall` sends `PATCH /api/transactions/{id}` with body `{categoryId:"<groceries id>"}` (recorded by `mockFetch`), shows toast `Transaction saved`, and the row label then reads `Groceries`.
- [component] `Delete` from the sheet:
  - removes the row from the list at once (20 → 19 `transaction-row` for November);
  - shows a toast `Transaction deleted` with action `Undo` (5000 ms);
  - calls `Haptics.notificationAsync(Warning)`;
  - sends **no** `DELETE` request yet.
- [component] Undo, case 1: pressing `Undo` within 5000 ms restores the row (count back to 20) and no `DELETE /api/transactions/{id}` is ever recorded, checked after advancing fake timers 6000 ms.
- [component] Undo, case 2: if `Undo` is not pressed, exactly one `DELETE /api/transactions/{id}` is recorded at 5000 ms, and the transactions, summary and streak queries are invalidated.
- [component] If the deferred `DELETE` returns 500, the row reappears and toast `Couldn't delete the transaction` (tone `danger`) is shown.
- [component] Flush: a pending delete is sent at once when the Transactions screen unmounts, and when `AppState` changes to `background` (mock `AppState` listener; one `DELETE` recorded immediately).
- [browser] Ana, `/transactions?month=2026-11`:
  - the `2 Nov` group's `[data-testid="group-total"]` text is `−€42.50`;
  - right-click (`contextmenu`) the `Starbucks` row → `[data-testid="row-actions"]` opens → click `Delete` → 19 rows → toast `Transaction deleted` with `Undo` visible → click `Undo` → 20 rows → wait 6 s → no `DELETE` request in the network log;
  - right-click `Starbucks` again → `Delete` → wait 6 s → exactly one `DELETE /api/transactions/{id}` returned 200 → reload → 19 rows.
- [browser] Category filter (resolve ids by name from `GET /api/categories`): before the delete above, `/transactions?category={groceriesId}&month=2026-11` → 6 `transaction-row`, and `/transactions?category={eatingOutId}&month=2026-11` → 3; after it, the Eating out URL → 2. Re-seed afterwards.

**Verification:**
- New tests:
  - `apps/mobile/app/(tabs)/transactions.test.tsx`
  - `apps/mobile/components/RowActionsSheet.test.tsx`
- Fixture: §12 seed November (20 rows; `2 Nov` Mercator −42.50; `8 Nov` transfers; `15 Nov` Amazon USD; `Market stall` uncategorised; Eating out = Restavracija, Starbucks, Bolt Food).
- dev-browser flow: as in the two `[browser]` criteria. Re-run `npm run seed:dev -- --reset` afterwards to restore the deleted Starbucks row.
- Regression risk: the locked `transaction-row` testIDs and colours; the FAB hide-on-scroll; native pull-to-refresh. The deferred delete is lost if the app is killed within 5 s without a background event: the row survives, which is the safe direction.

---

### UI-009b: Transactions: swipe panes, screen-reader actions and new-row flash

**Description:** As a user, I want to swipe a row to delete or recategorise it, and screen-reader users want the same actions, so that tidying the list is quick for everyone.

**Acceptance Criteria:**
- [component] `TransactionRow` is wrapped in `ReanimatedSwipeable` (`testID="swipeable-row"`) with `activeOffsetX` ±12:
  - `renderRightActions` (revealed by swiping left) renders `testID="swipe-delete"`: `backgroundColor` `danger` `#C62828`, width 80, `trash` icon 22 and label `Delete` in `onDanger` `#FFFFFF`. It is only present for non-bank rows. Test: `getByTestId("swipe-delete")` flattened style has `backgroundColor: "#C62828"`.
  - `renderLeftActions` renders `testID="swipe-category"`: `backgroundColor` `primary` `#5B3DF5`, `pricetag` icon and label `Category` in `onPrimary`.
  - Pressing `swipe-delete` runs the same deferred delete as UI-009a. Pressing `swipe-category` opens `Pick a category`.
  - Pressed state: each pane's face darkens to its lip colour (`dangerLip` / `primaryLip`) while pressed.
- [component] Accessibility: every row has `accessibilityActions` `[{name:"edit",label:"Edit"},{name:"changeCategory",label:"Change category"},{name:"delete",label:"Delete"}]` (no delete for bank rows). `fireEvent(row, "accessibilityAction", {nativeEvent:{actionName:"delete"}})` runs the deferred delete.
- [component] With `MotionOverride value={true}`, a newly added row (an id not present in the previous render) runs `withSpring(1, springs.pop)` from scale 0.9 and a 600 ms `primarySoft` background flash (`testID="row-flash"` present for 600 ms). With motion off there is no `row-flash`.
- [component] Dependencies: `react-native-gesture-handler` is a direct dependency of `apps/mobile` at the SDK 58 version; `npx expo install --check`, `npx expo-doctor` and `npm run export:web -w apps/mobile` pass. The root is wrapped in `GestureHandlerRootView`.
- [browser] Ana, `/transactions?month=2026-11`:
  - drag the `Market stall` row 120 px to the left with mouse down/move/up → `[data-testid="swipe-delete"]` is visible → click it;
  - the row disappears, 19 rows remain, and the toast `Transaction deleted` with `Undo` is visible;
  - click `Undo` → 20 rows → wait 6 s → reload → still 20 rows, and no `DELETE` request appears in the network log.
- [android] Swiping a row left past 80 dp fires one light haptic at the threshold. **NOT RUN: no emulator.**

**Verification:**
- Extended tests: `apps/mobile/components/TransactionRow.test.tsx`, `apps/mobile/app/(tabs)/transactions.test.tsx`.
- Fixture: §12 seed November.
- dev-browser flow: as in the `[browser]` criterion; re-seed afterwards.
- Regression risk: swipe gestures must not block vertical scroll (`activeOffsetX` ±12); the locked `transaction-row` colours.

---

### UI-010: Add-transaction flow with celebratory feedback

**Description:** As a user, I want adding a transaction to feel quick and rewarding, so that I keep logging every day.

**Acceptance Criteria:**
- [component] `TransactionForm` keeps every role and label locked by ui-v2 §1.1:
  - the `switch` named `Expense` (checked by default, `valueChange`);
  - radio categories and accounts;
  - labels `Amount`, `Description`, `Date` and `Note`;
  - `Save`.

  The Expense switch row shows the label `Expense` (with `arrow-up-circle` in `danger`) when on, and `Income` (with `arrow-down-circle` in `income`) when off. `trackColor` stays `{true:"#C62828", false:"#15803D"}` (locked).
- [component] The amount field is `variant="amount"` (Nunito Black 44, `adjustsFontSizeToFit`, `minimumFontScale={0.6}`). With `MotionOverride value={true}`, each change of the amount text runs `withSequence(withTiming(1.06,{duration:80}), withSpring(1, springs.pop))` on the amount text scale.
- [component] On a successful `POST /api/transactions` from `transaction/new`:
  - `Haptics.notificationAsync(Success)` is called once;
  - toast `Transaction added` (tone success) is shown;
  - the summary, budgets and `streak` queries are invalidated: `mockFetch` records a second `GET /api/streak` after the POST.
- [component] Streak celebration (conditional on §11 Q0): `GET /api/streak` is mocked to return `{current:2, todayLogged:false, today:"2026-11-20", days:STREAK_DAYS}` before the POST and `{current:3, todayLogged:true, …}` after it. `CelebrationSheet` (`testID="celebration"`) opens with:
  - `clink-cheer`;
  - title `3-day streak!`;
  - body `You've logged something 3 days in a row.`;
  - one button `Nice`.

  With `{current:3}` → `{current:4}`, no celebration opens (4 is not a milestone). With `{current:3, todayLogged:true}` → `{current:3}`, none opens.
- [component] With `MotionOverride value={true}`, the celebration renders `Confetti` (`testID="confetti"`) with 60 particle children on iOS and 40 on web (`Platform.OS = "web"`). It unmounts after `durations.celebrate` (2200 ms). With motion off, no `confetti` is rendered, and the sheet still opens with `clink-cheer`.
- [component] Each celebration trigger fires at most once per app session per milestone. Mocking the 2 → 3 change twice in one session opens the sheet once.
- [browser] After `npm run seed:dev -- --reset`, Ana (streak 1):
  - from `/transactions` FAB, add `Coffee`, amount `4.50`, category `Eating out`, date today → toast `Transaction added`;
  - `[data-testid="streak-chip"]` still shows `1` and no `[data-testid="celebration"]` exists (same day);
  - `/budgets` (current month; Ana's budgets apply from 2026-11 onward, and the seed has no rows after November) shows the Eating out `budget-row` text `€55.50 left`.
- [browser] Ana, `/transactions?month=2026-11` → FAB → add `Coffee` `4.50` `Eating out`, date `2026-11-20` → `/budgets?month=2026-11` shows `€20.50 over` on Eating out (the v1 path, unchanged). Re-seed afterwards.

**Verification:**
- New tests:
  - `apps/mobile/app/transaction/new.test.tsx`
  - `apps/mobile/components/CelebrationSheet.test.tsx`
  - `apps/mobile/components/brand/Confetti.test.tsx`
  - `apps/mobile/components/TransactionForm.test.tsx` (extend)
- Fixture: §12 seed. Streak responses are mocked in component tests with `STREAK_DAYS`.
- dev-browser flow: as in the two `[browser]` criteria; re-seed between and afterwards.
- Regression risk: the locked `TransactionForm.test.tsx` roles. The default date logic (today vs first of month). Confetti on low-end web (cap at 40). The query invalidation order (summary, budgets, streak).

---

### UI-011: Budgets with health states, pace tick and worried mascot

**Description:** As a user, I want each budget to tell me whether I'm on pace, and a gentle nudge when I'm over, so that budgets feel like a game I can win rather than a spreadsheet.

**Acceptance Criteria:**
- [component] Each `budget-row` shows a `budget-health` Badge from `budgetHealth()`, using the §8.6 health mapping:
  - `On track` (tone income)
  - `Watch` (tone warning)
  - `Over` (tone danger)

  Ana November (past month, so day = daysInMonth): Groceries → `On track`, Eating out → `Over`.
- [component] `ProgressBar` keeps `budget-bar-fill` with the static `width` `"80%"` / `"100%"` / `"74%"` (locked). Its `minHeight` is 14, radius pill, track `primarySoft`, and fill `fillOk` `#0B8F68` (ok), `fillWatch` `#A87400` (warning) or `fillOver` `#E0283A` (over), keyed by the API `status`. For the **current** month only, it renders `budget-pace-tick`, a 2×20 `primary` bar at `left = day/daysInMonth` percent. Test with the month `2026-12` and a mocked date of `2026-12-15`: the tick `left` is `"48.38709677419355%"` (15/31). For `2026-11` (past) there is no tick.
- [component] When at least one budget is over, a strip `budget-worried` renders above `By category`. It holds `Clink mood="worried" size={56}` and the text `{first over category} is {amount} over.` (first in `sortByHealth` order); for Ana November that is `Eating out is €16.00 over.` With none over, no strip is rendered.
- [component] With `MotionOverride value={true}`, an over-budget fill runs a one-shot wobble: `withSequence` of translateX `6, -6, 4, -4, 0`, 60 ms each, after the grow animation.
- [component] Saving a budget in the `Set a budget` sheet calls `Haptics.notificationAsync(Success)` (unchanged) and shows toast `Budget saved`. A save with `0` shows `Budget must be greater than 0` and calls `Haptics.notificationAsync(Error)`.
- [component] The hero shows `€X left` or `€X over` (existing copy). Ana November total is €360.00 budget against €316.00 spent: the hero text is `€44.00 left`.
- [browser] Ana, `/budgets?month=2026-11`:
  - 2 `[data-testid="budget-row"]`;
  - `[data-testid="budget-health"]` texts `On track` and `Over`;
  - `[data-testid="budget-worried"]` text `Eating out is €16.00 over.`;
  - the Groceries `budget-bar-fill` style width `80%`;
  - the hero contains `€44.00 left`.
- [browser] Ana, `/budgets?month=2026-11` → `Set a budget` → pick `Groceries` → enter `250` → `Save budget`:
  - the toast `Budget saved` appears;
  - the Groceries row shows `budget-health` `On track` and the fill width becomes `96%` (240/250);
  - re-seed afterwards.

**Verification:**
- New tests:
  - `apps/mobile/app/(tabs)/budgets.test.tsx` (extend from UI-005)
  - `apps/mobile/components/BudgetRow.test.tsx` (extend)
  - `apps/mobile/components/ProgressBar.test.tsx`
- Fixture: §12 seed budgets.
- dev-browser flow: as in the two `[browser]` criteria.
- Regression risk: locked `budget-bar-fill` widths and the `BudgetRow` `#C62828` over label. The `€20.50 over` v1 path.

---

### UI-012: Import and Smart import celebrations

**Description:** As a user, I want finishing an import to feel like an accomplishment, so that the chore of importing a statement ends on a high.

**Acceptance Criteria:**
- [component] `import.tsx`:
  - The result `import-result` keeps the text `6 imported · 0 duplicates · 2 skipped (pending or reverted)`.
  - With `imported > 0` it renders `Clink mood="cheer" size={96}` instead of `SuccessCheck` and calls `Haptics.notificationAsync(Success)`.
  - With `MotionOverride value={true}` it renders `confetti`.
  - With `imported = 0` (mock `{imported:0, duplicates:6, skipped:2}`) it renders `Clink mood="idle" size={96}` and no confetti.
- [component] `smart-import.tsx` done state (`smart-import-result`): an `AiMark state="done"` (not decorative, label `Done`) plays; with motion on `confetti` renders. The displaySm count `3` and the text `transactions added` are unchanged.
- [component] `smart-import.tsx` analysing state (`smart-import-analysing`):
  - `Thinking size={56}` (variant `ai`) keeps the label `Reading your file…`;
  - the three steps render as a vertical "path": 3 nodes of 40 px joined by a 4 px dashed `outline` track; done nodes are Grape with an `onPrimary` check, the active node has an `ai`-coloured 3 px ring that pulses (scale 1→1.06, 900 ms loop, motion only);
  - step copy and timings (1.5 s, 4 s, 10 s note) are unchanged.
- [component] "AI suggested" state in `components/import/ReviewRowItem.tsx`:
  - the category chip renders with a 1.5 px **dashed** `ai` border and `testID="ai-suggested-chip"` iff the draft row's `categorySource === "ai"`;
  - editing the category in `RowEditorSheet` sets that draft row's local `categorySource` to `null` (client-only state, no API change), after which the chip has a solid `outline` border and no `ai-suggested-chip` testID;
  - `ReviewRowItem.test.tsx` covers both states.
- [browser] Ana, `/import` → pick `Revolut EUR` → choose `packages/core/fixtures/revolut-2026-11.csv`:
  - `[data-testid="import-result"]` shows `6 imported · 0 duplicates · 2 skipped (pending or reverted)` and `[data-testid="clink-cheer"]` exists;
  - importing the same file again shows `0 imported · 6 duplicates · 2 skipped (pending or reverted)` and `[data-testid="clink-idle"]`.
- [browser] `npm run seed:dev -- --reset`, then with `AI_PROVIDER=mock` (1500 ms delay), Ana, `/smart-import`:
  - upload `apps/api/test/fixtures/generic-bank.csv` → `[data-testid="smart-import-analysing"] [data-testid="ai-mark-thinking"]` exists;
  - when review appears, exactly **2** `[data-testid="ai-suggested-chip"]` exist: `Kino Dvor` (Entertainment) and `Pekarna Osem` (Eating out). (`Mercator` and `LIDL LJUBLJANA 4411` are categorised by built-in rules, `categorySource: "rule"`; `Refund from friend` has no category.) The count also equals the number of review rows with `categorySource === "ai"` in the draft API response;
  - commit → `[data-testid="smart-import-result"]` shows the count and an `[data-testid="ai-mark"][aria-label="Done"]`. Re-seed afterwards.

**Verification:**
- Extended tests: `apps/mobile/app/import.test.tsx`, `apps/mobile/app/smart-import.test.tsx`; new `apps/mobile/components/import/ReviewRowItem.test.tsx`.
- Fixture: `revolut-2026-11.csv` and `generic-bank.csv`, with the mock AI provider (`mockExtraction` confidence 0.9 ≥ `AI_CATEGORY_MIN_CONFIDENCE` 0.6).
- dev-browser flow: as in the two `[browser]` criteria; re-seed afterwards.
- Regression risk: the `/import` copy is locked. Smart import draft resume. The Close-confirm during review.

---

### UI-013: Insights screen with the AI mark

**Description:** As a user, I want Insights to feel like a smart companion rather than another list, so that I actually read the tips.

**Acceptance Criteria:**
- [component] The ready summary `insights-summary` has a 2 px gradient border drawn by an SVG `LinearGradient` from `aiFrom` `#06B6D4` to `aiTo` `#6D5DFC` at 135° (`testID="ai-gradient-border"`), on a `surface` fill.
  - The header row is a decorative `AiMark size={20}`, the month overline in `ai` `#A21CAF`, and Badge `AI`.
  - The headline is `title2` and the summary is `body`.
  - The existing texts `Updated {relative}` and the stale strip copy are unchanged.
- [component] Each `insights-tips` tip is a chunky Card (`Card` with lip) with a number badge (`1`, `2`, …) in a 32 px Gold circle (`#FFC21A`, text `onGold` `#3A2A00`), the title and the category Pill.
- [component] Ask: while waiting, the existing `Thinking variant="dots" label="Thinking"` is shown (unchanged). The answer text is shown in full when it arrives (no word-by-word reveal; §7). The disclaimer copy is unchanged.
- [component] The suggestion pills `Where can I save?`, `Why is this month different?` and `How much on eating out?` are chunky Pills. Pressing one calls `Haptics.selectionAsync` and sends `POST /api/insights/ask` (existing route) with that question.
- [browser] With `AI_PROVIDER=mock`, after `npm run seed:dev -- --reset`, Ana, `/insights?month=2026-11`:
  - when ready, `[data-testid="ai-gradient-border"]` exists and `[data-testid="insights-tips"]` has ≥ 1 tip whose number badge has computed background `rgb(255, 194, 26)`;
  - click `Where can I save?` → within 5 s `[data-testid="ask-answer"]` has the text `You spent €650.00 on Housing in November 2026.` (`mockAsk` in `apps/api/src/ai/mock.ts`; Housing is Ana's top November category).

**Verification:**
- Extended tests: `apps/mobile/app/insights.test.tsx`.
- Fixture: mock AI provider insight and ask responses (existing).
- dev-browser flow: as in the `[browser]` criterion.
- Regression risk: `insights-*` testIDs, the consent flow (`AiConsent`) and the `AI_UNAVAILABLE` (503) empty state copy `Insights aren't available right now.`

---

### UI-014: Auth screens

**Description:** As a new user, I want the first screens I see to be welcoming and on-brand, so that I trust the app from the first second.

**Acceptance Criteria:**
- [component] `AuthScreen` layout, top to bottom:
  1. `Logo size={72}` (not decorative)
  2. heading (`title1`, `accessibilityRole="header"`)
  3. body muted
  4. form fields
  5. primary `Button` (lg, full width)
  6. links

  It has max width 420, centred, with the background `background` token.
- [component] `(auth)/login.tsx` copy is unchanged: `Log in to Money Tracker`, `Welcome back. Your money, at a glance.`, `Email`, `Password`, `Forgot password?`, `Log in`, `New here? Sign up` and the error `Enter a valid email address`.
- [component] With `MotionOverride value={true}`, the heading runs a masked line-rise: each line's `translateY` goes from 135% of the line height to 0 over 1050 ms with `bezier(.16,1,.3,1)`, and the second line is delayed 120 ms. With motion off the heading renders static.
- [component] A wrong password (mock `POST /api/auth/sign-in/email` → 401 with code `INVALID_EMAIL_OR_PASSWORD`):
  - the text `Wrong email or password` is shown;
  - `Haptics.notificationAsync(Error)` is called;
  - with motion on, the form container runs a ±6 px, 400 ms shake.
- [browser] Logged out, `/login`:
  - `[data-testid="app-logo"]` is present and the `Log in to Money Tracker` heading is visible;
  - log in with `ana@example.test` / `wrong-password-1` → the text `Wrong email or password` appears and `location.pathname` is still `/login`;
  - log in with `correct-horse-9` → `location.pathname` is `/` and the `Home` tab is present.
- [android] `login-persists.yaml` passes. **NOT RUN: no emulator.**

**Verification:**
- New tests: `apps/mobile/app/(auth)/login.test.tsx`.
- Extended tests: signup and forgot-password tests (UI-005).
- Fixture: seed users Ana and `unverified@example.test`.
- dev-browser flow: as in the `[browser]` criterion.
- Regression risk: the Maestro flow text. The Better Auth cookie handling on native (commit 1f9d0d2) must not change.

---

### UI-016: Accessibility, reduced motion and web parity sweep

**Description:** As a user who uses a screen reader, a keyboard, large text or reduced motion, or who opens the web version, I want every playful element to have a calm, equivalent path, so that nothing is lost to me.

**Acceptance Criteria:**
- [component] `apps/mobile/test/reduced-motion.test.tsx` renders, with motion off: Home (Ana November mocks), Budgets, Transactions, `transaction/new` (after a save into a milestone), `import` result, Insights ready and AuthScreen. For each it asserts:
  - no call to `withRepeat`, `withSpring` or `withDecay`;
  - no `confetti` element;
  - all locked texts present at first render.

  It also asserts that `BottomSheet` and `Toast`, opened with motion off, animate opacity only (no `translateY` in their animated styles), per the §8.5 reduced-motion column.
- [component] Every `Pressable`-based primitive (`Button` all sizes, `IconButton`, `Fab`, `Pill`, `QuickAction`, `StreakChip`, `HealthRing`, `SettingRow`, toast action) has `minHeight` plus vertical `hitSlop` of at least 48 (values in §8.6), and an `accessibilityLabel` or text child. Each is checked by a parametrised test in `components/primitives.test.tsx`.
- [component] Decorative art (`Clink`, `Confetti`, `Logo decorative`, `AiMark decorative`) has `accessible={false}` and `importantForAccessibility="no-hide-descendants"`. Non-decorative `AiMark` carries the label `AI`, `Thinking` or `Done`. A test renders Home (AI on) and asserts `queryAllByLabelText("AI")` has length 0 (every Home AiMark sits next to text).
- [component] `theme.test.ts` iterates `BADGE_TONES` × {light, dark}, calls `toneColors(tone, palette[scheme])`, and asserts `contrast(fg, bg) ≥ 4.5`. Adding a tone to `BADGE_TONES` without a working colour pair fails the test. It also asserts the §8.2 text pairs used by `Toast` (`onInverse/inverse`, `toastAction/inverse`), `Button` (every variant's label/face except disabled) and `StreakChip` (`onGold/gold`, `goldText/goldSoft`).
- [browser] At 390×844 and at 1280×800, for each of `/?month=2026-11`, `/transactions?month=2026-11`, `/budgets?month=2026-11`, `/accounts`, `/settings`, `/insights?month=2026-11` and `/login`:
  - `document.documentElement.scrollWidth <= window.innerWidth`, so there is no horizontal scroll;
  - zero console errors.
- [browser] Keyboard on web, `/transactions?month=2026-11`:
  - Tab focuses the first `transaction-row`, and its computed `outline` is `3px solid rgb(91, 61, 245)`;
  - pressing `Shift+F10` or the `ContextMenu` key opens `row-actions` (web keyboard path to swipe actions);
  - `Escape` closes it.
- [browser] With `prefers-reduced-motion: reduce` emulated:
  - with a MutationObserver installed before navigating to `/?month=2026-11`, the recorded text values of `[data-testid="home-spent"]` are exactly `["Spent €1,200.30"]`;
  - after `npm run seed:dev -- --reset`, `/import` → `Revolut EUR` → `revolut-2026-11.csv` → `[data-testid="clink-cheer"]` exists and `document.querySelectorAll('[data-testid="confetti"]').length === 0`. Re-seed afterwards. (A milestone without confetti is covered by the UI-010 component test.)
- [browser] Dark-mode contrast sweep on the 7 pages above: for every `[data-testid$="-amount"]`, `[data-testid="group-total"]` and `[data-testid="budget-health"]` element, compute the contrast of its computed `color` against the nearest ancestor's opaque computed `background-color`: all ≥ 4.5:1. In light mode run the same sweep; the only allowed failures are light `transfer` on `surface` (3.25) and on `background` (3.19), per §8.2 "Known exceptions".

**Verification:**
- New tests: `apps/mobile/test/reduced-motion.test.tsx`.
- Extended tests: `components/primitives.test.tsx` and `lib/theme.test.ts`.
- Fixture: §12 seed and the CSV fixture.
- dev-browser flow: as in the `[browser]` criteria, at two viewport sizes, light and dark, reduced motion on.
- Regression risk: hitSlop changes can overlap adjacent targets in dense rows (review rows, bank rows). Keyboard handlers on web must not steal Tab focus from inputs.

---

## 6. Functional Requirements

- FR-1: All colours come from `lib/theme.ts` (§8.2). The light `text`, `income`, `danger` and `transfer` values stay `#111418`, `#15803D`, `#C62828` and `#8A8F98`. ESLint (root config) rejects hex literals in `apps/mobile/{app,components,lib}/**`, except test files, `components/brand/**` and `lib/theme.ts`.
- FR-2: All text uses Nunito (500/700/800/900) via `fontFamily`. The system font is the fallback only if fonts fail to load within 3000 ms. Amounts use `fontVariant: ["tabular-nums"]`; if UI-001's measurement shows Nunito ignores it on web, amounts use the system font instead.
- FR-3: Every primary pressable (Button, IconButton, Fab, Pill, QuickAction, pressable Card, StreakChip) uses a face + lip construction. Pressing moves the face down by the lip depth in 60 ms, and releasing springs back with `springs.release`.
- FR-4: Haptics (native only, and only when the Haptics pref is on):
  - `selection` on press-in of chunky pressables, tab switches, pills and pickers;
  - `impactLight` on long-press and the swipe threshold;
  - `impactMedium` on `dangerSolid`;
  - `success` on save, import and celebration;
  - `warning` on delete;
  - `error` on validation or auth failure.
- FR-5: One logo, "Line M" (§8.7), is used for the iOS icon, the Android adaptive icon (foreground, background and monochrome), the favicon, the splash and the in-app `Logo`. The PNGs are rendered in place into `apps/mobile/assets/*.png` from the SVG sources by `npm run icons -w apps/mobile`.
- FR-6: One AI mark, "Bot Buddy" (§8.8), is used for every AI surface. The `sparkles` icon name must not appear in `apps/mobile/app`, `components` or `lib`; the lint rule covers the same three folders.
- FR-7: The mascot Clink (§8.9) is used per the §8.9 state-to-mood table. It is always decorative for assistive technology.
- FR-8 (conditional on §11 Q0): `GET /api/streak?tz=<IANA zone>` (session required):
  - returns `{current, todayLogged, today, days: [{date, logged}] ×7}`, computed from the distinct local dates of the user's `transactions.created_at` where `source ∈ {manual, csv, smart}` and `created_at ≤ now`, within the last 400 days;
  - with no session: 401 `{"error":"Unauthorized"}`;
  - with an unknown zone: 422 `{"error":"Unknown time zone"}`;
  - with no `tz`: UTC.
- FR-9: Budget health `on-track | watch | over` is computed client-side by `budgetHealth` in `packages/core` against the month's pace (past months use the full month), with `over` checked first. The Home ring shows `onTrack of total`.
- FR-10: Celebrations (a `CelebrationSheet` or the import result mascot, plus confetti when motion is enabled) fire:
  - when a transaction save moves the streak onto a value in `STREAK_MILESTONES` (conditional on §11 Q0);
  - when a CSV import imports ≥ 1 row;
  - when a Smart import commit finishes.

  Each fires at most once per session per milestone.
- FR-11: Transactions rows support swipe left (reveals Delete, non-bank rows only), swipe right (reveals Category), long-press or right-click (actions sheet), the keyboard context-menu key (web) and screen-reader actions. Delete is deferred 5000 ms behind an `Undo` toast, and flushed on unmount or backgrounding.
- FR-12: Day groups on Transactions show a signed base-currency total of non-transfer rows. A group of only transfers shows no total.
- FR-13: Per-device preferences `haptics` and `reduceMotion` are stored locally (SecureStore on native, localStorage on web) and apply at once.
- FR-14: When motion is disabled (OS, pref or Jest), behaviour follows the §8.5 reduced-motion column: every animated value renders its final state at once, no looping animation runs, confetti is not rendered, sheets and toasts fade only, and chunky press compression stays without the spring overshoot.
- FR-15: Toasts support tones (neutral, success, danger), an optional action button, a FIFO queue, and a default duration of 3000 ms (5000 ms with an action).
- FR-16: Navigation keeps five tabs (Home, Transactions, Budgets, Accounts, Settings). On native, modals slide from the bottom and pushed screens from the right, or fade in 150 ms when motion is disabled.
- FR-17: All text/background token pairs listed in §8.2 meet 4.5:1, and the non-text pairs listed in §8.2 meet 3:1, checked by `lib/theme.test.ts`. The known exceptions are listed and not asserted.
- FR-18: Large text: every component height in §8.6 is a `minHeight`; text styles carry the `maxFontSizeMultiplier` in §8.3; hero and amount text use `adjustsFontSizeToFit` with `minimumFontScale` 0.6.

## 7. Non-Goals (Out of Scope)

- **Achievements, badges, XP, levels and leaderboards.** These are not built in this PRD (see §11 Q9). The streak and the health ring are the only gamification.
- **Onboarding progress path or checklist** (§11 Q10).
- **Sound effects** and any `expo-audio` dependency (§11 Q8).
- **Streak freezes or repair** (§11 Q7).
- **Manual theme override** (System / Light / Dark in Settings). The app follows the OS scheme (§11 Q16).
- **An About / version row** in Settings (§11 Q16).
- **A typed, word-by-word Ask answer reveal** on Insights (§11 Q16).
- **iOS 18 dark and tinted home-screen icon variants** (§11 Q17).
- **apple-touch-icon and PWA 192/512 icons.** The web build is `output: "single"` with a favicon only.
- **Real progress percentages for Smart import.** The API does not report chunk progress. Step timings stay as they are.
- **Changes to v1 behaviour:** amounts, routes other than `GET /api/streak`, AI prompts, import parsing, bank sync, budgets maths and recurring detection.
- **No new tables or migrations.**
- **Structural redesign of Accounts, Categories, Recurring and Banks** beyond the primitive restyle (UI-002) and mascot empty states (UI-005). No category editing, recolouring or reordering. No account carousel.
- **List virtualisation** (FlatList/FlashList) and infinite scroll. `Load more` stays.
- **A date picker, a custom numeric keypad** and replacing the `Expense` Switch (it is locked by tests).
- **Merchant or bank logos.**
- **Lottie, Skia, expo-linear-gradient and expo-blur.** Gradients are drawn with `react-native-svg`.
- **Changes to v1 §7 non-goals around AI** (already superseded by the shipped smart-import work; documenting that is a separate PRD).
- **Deploying to production** as part of these stories. Deployment follows the existing process after the user's review.

## 8. Design Considerations

**Design: no prototype (user asked for no artifacts).** This section is the visual contract instead. Implementations are checked against these exact values, and any intentional difference is reported per story.

### 8.1 Direction

"Playful ledger" means:
- **Tactile chunky surfaces.** Pressables have a solid lip. Static surfaces are flat, with a 2 px outline and no blur shadow.
- **One hero colour, Grape,** for actions and "now".
- **One accent, Gold,** for reward: the coin, the streak, celebrations and Clink.
- **Mint and red** for money meaning. Colour never carries meaning alone: amounts always carry a `+` or `−` sign, and health always carries a word (the word is the primary signal; the ring and dots support it).
- **Rounded Nunito type** with heavy weights for numbers.

**Sources** (what was taken, with exact references):
- Armirana Zemljina, `~/grega-rotar/armiranazemljina-si/site/assets/css/style.css`:
  - `:320`: masked line-rise, `cubic-bezier(.16,1,.3,1)` 1.05 s → UI-014 heading.
  - `:871`: overshoot `cubic-bezier(.34,1.56,.64,1)` → `easings.overshoot`.
  - `:775` and `:978`: `prefers-reduced-motion` blocks → the reduced-motion kill switch (FR-14).
  - One loud accent on a calm base → Grape + Gold on cream (design reading of the whole site, not one line).
- ProcessSpace, `~/ps/ProcessSpace/docs/design/design-system.md`:
  - `:55`: the contrast guard (colours darkened until 4.5:1) → `lib/theme.test.ts`.
  - `:313`: lint `no-restricted-syntax` to enforce design rules → the no-raw-hex and no-`sparkles` rules.
- Original to this PRD (no external source): one AI mark tied to its meaning, tone pairs for badges, the dashed "AI suggested" chip, the stepped "path" for Smart import progress, the coin mascot and the coin-stack streak motif.

**Deliberately not Duolingo** (feel, not assets): sentence-case button labels (not uppercase), no green brand, no `#58CC02` green, no `#FFC800` yellow (our Gold is `#FFC21A` on a Grape base and is never paired with green as a brand), no owl or bird, no flame icon (the streak motif is a coin stack, `StreakCoin`), and Nunito rather than Feather.

### 8.2 Colour tokens (`lib/theme.ts`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#FFFDF7` | `#14122B` | Screen canvas |
| `surface` | `#FFFFFF` | `#1D1A3A` | Cards, sheets, tab bar, Switch thumb |
| `surface2` | `#F3F0FF` | `#262250` | Inset wells, chips, skeleton blocks |
| `surface3` | `#ECE8F8` | `#2E2870` | Pressed ghost, disabled face (`disabledFace`) |
| `outline` | `#E8E4F5` | `#3A3566` | Decorative only: card borders and card lips |
| `outlineStrong` | `#8F89B8` | `#8A84B8` | Control boundaries: TextField border, unselected Pill border, Switch off track |
| `text` | `#111418` **locked** | `#FFFDF7` | Primary text; Clink body outline in dark |
| `muted` | `#5E5A85` | `#B8B5D6` | Secondary text, inactive tab |
| `primary` | `#5B3DF5` | `#6C4CF5` | Button face, FAB, selected pill, focus ring (light), Switch on track |
| `primaryLip` | `#3F25C7` | `#3F25C7` | Lip under primary |
| `onPrimary` | `#FFFFFF` | `#FFFFFF` | Text on primary |
| `primaryText` | `#5B3DF5` | `#C4B5FD` | Links, ghost buttons, active tab label, focus ring (dark) |
| `primarySoft` | `#E9E4FF` | `#2E2870` | Active tab pill, ring and bar track, row flash |
| `gold` | `#FFC21A` | `#FFC21A` | Coin, streak chip face, tip numbers, confetti |
| `goldLip` | `#D9A000` | `#D9A000` | Lip under gold |
| `onGold` | `#3A2A00` | `#3A2A00` | Text and icons on gold |
| `goldText` | `#8A5A00` | `#FFC21A` | Gold-meaning text on background |
| `goldSoft` | `#FFF3CC` | `#3A2E12` | Streak chip "not yet today" |
| `goldSoftLip` | `#F2D98A` | `#5A4A1E` | Lip under `goldSoft` |
| `mint` | `#12B886` | `#2EE6A8` | Graphic income, success button face |
| `mintLip` | `#0B7A58` | `#0B7A58` | |
| `onMint` | `#06281D` | `#06281D` | |
| `income` | `#15803D` **locked** | `#2EE6A8` | Income amounts (text), on-track word |
| `incomeText` | `#146C34` | `#2EE6A8` | Text on `incomeSoft` |
| `incomeSoft` | `#E3F8EF` | `#163A33` | Income badge background |
| `danger` | `#C62828` **locked** | `#FF7A86` | Over text, danger outline label |
| `dangerSolid` | `#C62828` | `#C62828` | dangerSolid button face, swipe-delete pane |
| `onDanger` | `#FFFFFF` | `#FFFFFF` | Text and icons on `dangerSolid` |
| `dangerLip` | `#8E1B1B` | `#8E1B1B` | |
| `dangerOutline` | `#F5C2C2` | `#5A2A33` | Danger outline button border and lip |
| `coral` | `#FF4D5E` | `#FF4D5E` | Graphic only: confetti. Never text |
| `dangerSoft` | `#FDECEC` | `#3A1A24` | Danger badge and banner background |
| `warning` | `#8F5500` | `#FBBF24` | Watch text |
| `warningSoft` | `#FFF4E0` | `#3A2E12` | |
| `fillOk` | `#0B8F68` | `#2EE6A8` | On-track ring, bar fill and dot |
| `fillWatch` | `#A87400` | `#FFC21A` | Watch ring, bar fill and dot |
| `fillOver` | `#E0283A` | `#FF4D5E` | Over ring, bar fill and dot |
| `transfer` | `#8A8F98` **locked** | `#8A8F98` | Transfer amounts |
| `ai` | `#A21CAF` | `#E879F9` | AI text and labels |
| `aiSoft` | `#FBEAFE` | `#2A1840` | AI badge and avatar background |
| `aiFrom` / `aiTo` | `#06B6D4` / `#6D5DFC` | `#22D3EE` / `#8B7BFF` | AiMark gradient and gradient border only |
| `disabledText` | `#8F89B8` | `#6E6A99` | Disabled labels (exempt, see below) |
| `disabledLip` | `#D6D1EA` | `#2E2870` | Reserved; disabled chunky pressables render no lip |
| `clinkInk` | `#111418` | `#111418` | Clink strokes and features in both schemes |
| `overlay` | `rgba(17,20,24,.45)` | `rgba(0,0,0,.6)` | Sheet backdrop |
| `inverse` / `onInverse` | `#111418` / `#FFFDF7` | `#FFFDF7` / `#111418` | Toast |
| `toastAction` | `#C4B5FD` | `#6C4CF5` | Toast action label on `inverse` |
| `toastSuccessIcon` | `#12B886` | `#146C34` | Toast success icon on `inverse` |
| `toastDangerIcon` | `#FF4D5E` | `#C62828` | Toast danger icon on `inverse` |

Clink's blush `#FF9AA5` and sweat `#7CC4FA`, and the logo SVG colours, are illustration constants inside `components/brand/**` and `assets/brand/**` (exempt from the lint rule), not tokens.

**Required contrast pairs (text, ≥ 4.5:1).** Computed ratios are shown. `theme.test.ts` asserts each.

- **Light:**

  | Pair | Ratio |
  |---|---|
  | text/background | 18.16 |
  | text/surface | 18.47 |
  | muted/background | 6.30 |
  | muted/surface | 6.41 |
  | muted/surface2 | 5.71 |
  | muted/surface3 | 5.33 |
  | onPrimary/primary | 6.12 |
  | primaryText/background | 6.02 |
  | primaryText/surface | 6.12 |
  | primaryLip/primarySoft | 7.39 |
  | primaryText/primarySoft | 4.96 |
  | onGold/gold | 8.59 |
  | goldText/background | 5.83 |
  | goldText/goldSoft | 5.35 |
  | onMint/mint | 6.19 |
  | income/background | 4.93 |
  | income/surface | 5.02 |
  | incomeText/incomeSoft | 5.87 |
  | danger/background | 5.53 |
  | danger/surface | 5.62 |
  | onDanger/dangerSolid | 5.62 |
  | danger/dangerSoft | 4.92 |
  | warning/warningSoft | 5.56 |
  | ai/surface | 6.32 |
  | ai/aiSoft | 5.51 |
  | ai/background | 6.22 |
  | onInverse/inverse | 18.16 |
  | toastAction/inverse | 10.00 |
  | clinkInk/gold | 11.42 |

- **Dark:**

  | Pair | Ratio |
  |---|---|
  | text/background | 17.93 |
  | text/surface | 16.37 |
  | muted/background | 9.22 |
  | muted/surface | 8.42 |
  | muted/surface2 | 7.44 |
  | muted/surface3 | 6.42 |
  | onPrimary/primary | 5.26 |
  | primaryText/surface | 9.02 |
  | primaryText/primarySoft | 6.88 |
  | onGold/gold | 8.59 |
  | goldText/background | 11.28 |
  | goldText/surface | 10.30 |
  | income/background | 11.29 |
  | income/surface | 10.31 |
  | incomeText/incomeSoft | 7.71 |
  | danger/background | 7.28 |
  | danger/surface | 6.65 |
  | danger/dangerSoft | 6.19 |
  | onDanger/dangerSolid | 5.62 |
  | warning/surface | 9.98 |
  | warning/warningSoft | 7.96 |
  | ai/surface | 6.77 |
  | ai/aiSoft | 6.55 |
  | transfer/surface | 5.12 |
  | transfer/background | 5.61 |
  | onInverse/inverse | 17.93 |
  | toastAction/inverse | 5.17 |
  | clinkInk/gold | 11.42 |

**Non-text pairs (≥ 3:1).** `theme.test.ts` asserts each.

| Pair | Light | Dark |
|---|---|---|
| primary/background | 6.02 | 3.47 |
| primary/surface | 6.12 | 3.16 |
| outlineStrong/surface | 3.26 | 4.82 |
| outlineStrong/background | 3.21 | 5.28 |
| fillOk/primarySoft | 3.31 | 7.86 |
| fillWatch/primarySoft | 3.29 | 7.85 |
| fillOver/primarySoft | 3.75 | 3.92 |
| fillOk/surface (dots) | 4.08 | 10.31 |
| fillWatch/surface (dots) | 4.07 | 10.30 |
| fillOver/surface (dots) | 4.63 | 5.13 |
| toastSuccessIcon/inverse | 7.23 | 6.40 |
| toastDangerIcon/inverse | 5.69 | 5.53 |

**Known exceptions, not asserted:**
- Light `transfer` `#8A8F98` on `surface` is 3.25:1 and on `background` is 3.19:1. It is locked by existing tests, and transfers also carry the `Transfer` label (see §11 Q5).
- Disabled labels (`disabledText` on `surface3`) are 2.71:1 light and 2.53:1 dark. Disabled controls are exempt under WCAG 1.4.3.
- `outline` (`#E8E4F5`) is decorative only and is never the sole boundary of a control.

### 8.3 Typography (Nunito via `@expo-google-fonts/nunito`)

Families: 500 = `Nunito_500Medium`, 700 = `Nunito_700Bold`, 800 = `Nunito_800ExtraBold`, 900 = `Nunito_900Black`. There is no `fontWeight` key; Android ignores weight for custom families.

| Style | Size / line height | Family | Letter spacing | Other | `maxFontSizeMultiplier` |
|---|---|---|---|---|---|
| display | 44 / 50 | Black 900 | -0.5 | tabular-nums | 1.3 |
| displaySm | 32 / 38 | Black 900 | -0.3 | tabular-nums | 1.3 |
| title1 | 28 / 34 | ExtraBold 800 | -0.3 | | 1.6 |
| title2 | 22 / 28 | ExtraBold 800 | -0.2 | | 1.6 |
| headline | 17 / 22 | ExtraBold 800 | 0 | | 1.6 |
| body | 16 / 24 | Medium 500 | 0 | | 1.6 |
| callout | 15 / 20 | Bold 700 | 0 | | 1.6 |
| caption | 13 / 18 | Bold 700 | 0 | | 1.6 |
| overline | 12 / 16 | ExtraBold 800 | 0.8 | uppercase | 1.6 |
| button | 17 / 22 | ExtraBold 800 | 0.2 | sentence case | 1.6 |
| buttonSm | 14 / 18 | ExtraBold 800 | 0.2 | | 1.6 |
| tabLabel | 11 / 14 | Bold 700 (ExtraBold 800 when active) | 0.2 | | 1.3 |
| amountInput | 44 / 52 | Black 900 | -0.5 | tabular-nums | 1.3 |
| badge | 12 / 16 | ExtraBold 800 | 0.4 | uppercase | 1.2 |

Every amount (`AmountText`, `AnimatedAmount`, BalanceHeader values, `group-total`, budget amounts) sets `fontVariant: ["tabular-nums"]`. Hero and amount-input text use `adjustsFontSizeToFit` with `minimumFontScale` 0.6, so Black 44 fits at 320 px.

### 8.4 Space, radius, lip and elevation

- **Space:** unchanged (`xs 4, sm 8, md 12, lg 16, xl 20, xxl 24, x3 32, x4 40`).
  - Screen gutter: 16, rising to 20 at width ≥ 390 and 24 at ≥ 600.
  - Content max width: 720.
  - Section gap: 20.
- **Radius:** `xs 8` (badges), `sm 12` (small buttons, icon tiles), `md 16` (buttons, inputs, toasts), `lg 20` (cards, tiles), `xl 28` (sheets, hero card), `pill 999`.
- **Lip depths:** button 4, small button 3, icon button 3, FAB 5, pressable card 4, hero 6.
  - Lip colours: primary → `primaryLip`, gold → `goldLip`, goldSoft → `goldSoftLip`, mint → `mintLip`, dangerSolid → `dangerLip`, danger outline → `dangerOutline`, secondary and cards → `outline`.
- **Heights:** every height in §8.6 is a `minHeight`.
- **Elevation:**
  - Static content: none (2 px `outline` border).
  - Floating layers (BottomSheet, Toast, the row actions sheet): one shadow. In light it is `0 -8px 24px rgba(17,20,24,.12)` (native: `shadowOpacity .12`, `shadowRadius 12`, `elevation 8`). In dark there is no shadow, plus a 2 px `outline` top border.
  - `elevation()` in `tokens.ts` is deleted, and its call sites move to the lip or flat construction.

### 8.5 Motion

| Token / element | Value | Use | Reduced motion (FR-14) |
|---|---|---|---|
| `durations.press` | 60 ms, `Easing.out(Easing.quad)` | Face press-down | kept (compression stays), release has no overshoot |
| `durations.fast` | 150 | Fades, exits, reduced-motion screen fade | kept |
| `durations.base` | 220 | List enter, toast enter | list stagger off; toast fades 150 ms, no slide |
| `durations.slow` | 450 | Chart grow | final state at once |
| `durations.count` / `countMonth` | 600 / 400 | Amount count-up (unchanged) | off: final value at first render |
| `durations.ring` | 700 | Health ring fill | final value at once |
| `durations.celebrate` | 2200 | Confetti lifetime | no confetti |
| `easings.out` | bezier(.2,0,0,1) | Default enter | |
| `easings.in` | bezier(.3,0,1,1) | Exits, AiMark nodes collapsing | |
| `easings.inOut` | bezier(.4,0,.2,1) | Pulses | |
| `easings.overshoot` | bezier(.34,1.56,.64,1) | Check and badge "snap" | no snap; final state |
| `springs.release` | damping 14, stiffness 420, mass 0.6 | Chunky release overshoot | 60 ms timing, no overshoot |
| `springs.bounce` | damping 9, stiffness 260 | Tab icon, Clink cheer jump | off |
| `springs.pop` | damping 10, stiffness 300 | New row, amount digit, AiMark done core | off |
| `springs.sheet` | unchanged | BottomSheet open/close | sheet fades 150 ms, no slide |
| `springs.press` | unchanged | | |
| Fab hide on scroll | translateY 96 over 220 ms | | opacity 0 over 150 ms only |
| Screen transitions | slide (native) | | fade 150 ms |
| Clink blink and breathe | §8.9 | | off |
| AiMark idle drift / thinking loop | §8.8 | | off (static mark) |
| Error shake | ±6 px, 400 ms | | off (error text and haptic stay) |

Other rules:
- List enter stagger stays at 30 ms per item, capped at index 9, with translateY 12 → 0.
- Confetti:
  - 60 particles (40 on web); each is an 8×14 View with radius 3 in `primary`, `gold`, `mint`, `coral` or `primarySoft`;
  - origin is the top centre, with a spread of ±35°;
  - x uses `withDecay` at velocity 900–1400;
  - y uses `withTiming(+windowHeight, {duration: 1600–2200, easing: Easing.in(Easing.quad)})`;
  - rotateZ 0 → 720° and rotateX 0 → 360°;
  - it has `pointerEvents="none"`, is decorative, and unmounts at 2200 ms.

### 8.6 Component anatomy per state

**Button**

| Variant | Face | Lip | Label | Border |
|---|---|---|---|---|
| primary | `primary` | `primaryLip` | `onPrimary` | none |
| secondary | `surface` | `outline` | `primaryText` | 2 px `outline` |
| success | `mint` | `mintLip` | `onMint` | none |
| gold | `gold` | `goldLip` | `onGold` | none |
| danger (outline) | `surface` | `dangerOutline` | `danger` | 2 px `dangerOutline` |
| dangerSolid | `dangerSolid` | `dangerLip` | `onDanger` | none |
| ghost | transparent | none | `primaryText` | none; pressed bg `surface3` |

- **Sizes** (all `minHeight`):
  - lg/md: total 56 / 48, face 52 / 44, radius 16, padding-x 24 / 20, label `button`;
  - sm: total 39, face 36, lip 3, radius 12, padding-x 14, label `buttonSm`, hitSlop `{top:5, bottom:5}`;
  - icon 20 with an 8 gap.

**State matrix** (every pressable). Focus-visible for all: 3 px outline `primary` (dark `primaryText`) with a 2 px offset, web keyboard modality only.

| Component | Default | Pressed | Disabled | Loading | Error | Hit target |
|---|---|---|---|---|---|---|
| Button | table above | face translateY = lip depth in 60 ms, visible lip 0, release `springs.release` | face `surface3` (`disabledFace`), label `disabledText`, no lip, no motion, no haptic | 3 dots 6 px in label colour, scale .6 → 1 over 600 ms loop, staggered 120 ms; width fixed; `busy` | N/A (buttons have no error state; errors show on fields or toasts) | ≥ 48 (sm via hitSlop) |
| IconButton | soft: face `surface2`, lip `outline`, icon `primaryText`; plain: no face or lip; primary: Grape face and lip, icon `onPrimary` | soft/primary: translateY 3; plain: bg `surface3` | 40% opacity, no press, no haptic | N/A (no async icon actions) | N/A | 48×48, no hitSlop |
| Fab | Grape face, lip 5, `add` 28 `onPrimary` | translateY 5 | N/A (always enabled) | N/A | N/A | 64 |
| Card (pressable) | `surface`, 2 px `outline`, lip 4 `outline` | translateY 3 | N/A (no disabled cards) | N/A (screen loading uses skeletons, §8.10) | N/A | ≥ 64 |
| Pill | unselected `surface`, 2 px `outlineStrong`, label `text`; selected `primary` face, 3 px `primaryLip`, label `onPrimary` | translateY 2 | 40% opacity | N/A (pills are instant selections) | N/A | 40 + hitSlop `{top:4, bottom:4}` |
| QuickAction tile | `surface` face (first tile `primary`), lip 4 | translateY 4 | N/A (always enabled) | N/A | N/A | 96 |
| SettingRow | row bg `surface`, 36 px icon tile | row bg `surface2` | 40% opacity, no press | N/A | N/A | ≥ 64 |
| StreakChip | §StreakChip below | translateY 3 | N/A | not rendered until data arrives | not rendered | 36 + 3 lip + hitSlop `{top:5, bottom:4}` = 48 |
| HealthRing card | pressable Card | translateY 3 | N/A | not rendered until budgets load | not rendered | ≥ 120 |
| Swipe panes | `dangerSolid` / `primary` | face → `dangerLip` / `primaryLip` | N/A (delete pane absent for bank rows) | N/A | N/A | 80 × full row height (≥ 64) |
| Toast action | label `toastAction` | 60% opacity | N/A | N/A | N/A | `minHeight` 48 |
| Switch | see Switch below | native | 40% opacity | N/A | N/A | native (≥ 48 row) |

**Fab**
- Hidden on scroll down (unchanged behaviour): translateY 96 over 220 ms (opacity only under reduced motion).

**Card**
- Static: `surface`, 2 px `outline`, radius 20, padding 20.
- Hero (`home-hero`): radius 28, padding 24, lip 6 in `primary`.

**ListGroup rows**
- `surface` inside a static Card, row `minHeight` 64.
- Hairline: 2 px `surface2` dividers inset 68.
- Pressed row bg `surface2`.

**Pill / Chip**
- `minHeight` 40, radius pill, padding-x 16, label `callout`.

**TextField**
- `minHeight` 52 (amount 80), radius 16, bg `surface`, 2 px `outlineStrong`, label `callout` `text` above with a gap of 8, placeholder `muted`.
- Focus: border `primary` plus a 4 px `primarySoft` outer ring (`field-focus-ring`).
- Error: border `danger` plus a 4 px `dangerSoft` ring; `ErrorText` below with an `alert-circle` 16 icon; shake ±6 px over 400 ms (motion only); error haptic.
- Disabled: bg `surface2`, text `muted`.

**Switch** (`ThemedSwitch`, all switches except the locked `Expense` switch)
- `trackColor` `{true: primary, false: outlineStrong}`, `thumbColor` `surface`, `ios_backgroundColor` `outlineStrong`, disabled 40% opacity. Dark uses the same tokens' dark values.
- The `Expense` switch keeps its locked `trackColor` `{true:"#C62828", false:"#15803D"}`.

**Badge**

| Tone | Light fg / bg | Dark fg / bg |
|---|---|---|
| neutral | `muted` / `surface2` | `muted` / `surface2` |
| income | `incomeText` / `incomeSoft` | `income` / `incomeSoft` |
| warning | `warning` / `warningSoft` | `warning` / `warningSoft` |
| danger | `danger` / `dangerSoft` | `danger` / `dangerSoft` |
| ai | `ai` / `aiSoft`, leading decorative `AiMark size=14` | `ai` / `aiSoft` |
| primary | `primaryLip` / `primarySoft` | `primaryText` / `primarySoft` |
| gold | `onGold` / `gold` | `onGold` / `gold` |

All badges are `minHeight` 24, radius 8, padding-x 8, style `badge` (Nunito ExtraBold 12 uppercase, tracking 0.4).

**Health mapping** (Home ring, Home side list and Budgets badges use the same mapping)

| Health | Dot / ring / bar fill | Word | Word colour | Badge tone |
|---|---|---|---|---|
| on-track | `fillOk` | `On track` | `income` | income |
| watch | `fillWatch` | `Watch` | `warning` | warning |
| over | `fillOver` | `Over` | `danger` | danger |

Ring tone (from `healthSummary`): `mint` → `fillOk`, `gold` → `fillWatch`, `coral` → `fillOver`.

**Toast**
- Bottom 96 + inset, max width 480, `minHeight` 52, radius 16, bg `inverse`, label `callout` `onInverse`.
- Tones: success icon `checkmark-circle` 20 `toastSuccessIcon`; danger icon `alert-circle` 20 `toastDangerIcon`.
- Action: label ExtraBold 15 in `toastAction`, right aligned, `minHeight` 48.
- Enter: translateY 16 → 0 plus fade over 220 ms. Exit: fade over 150 ms.

**Tab bar**
- As in UI-006. Active pill 56×32, radius 16, `primarySoft`. Icon 26.

**StreakChip**
- `minHeight` 36, radius pill, padding-x 12, gap 6, lip 3, face `testID="streak-chip-face"`.
- Glyph: `StreakCoin` 18 (`components/brand/StreakCoin.tsx`, `testID="streak-coin"`), a stack of three coins drawn from `logo-small` geometry: three ellipses `rx 7 ry 2.5` at y 13, 9.5 and 6 in an 18 viewBox, with the top one carrying the slot. `variant="solid"` fills `onGold`; `variant="outline"` strokes `goldText` 1.5 with no fill. No flame.
- Logged today: face `gold`, lip `goldLip`, `StreakCoin solid`, number Nunito Black 18 `onGold`.
- Not logged yet today: face `goldSoft`, lip `goldSoftLip`, `StreakCoin outline`, number `goldText`.

**StreakSheet day circle**
- 36 px.
- Logged: `gold` fill, `checkmark` 18 `onGold`.
- Not logged: `surface2` fill with a 2 px `outlineStrong` border.
- Today pending: 2 px dashed `primary` border.
- Weekday label `caption` `muted` below.

**HealthRing**
- SVG 120×120, r 53, stroke 14, round caps.
- Track `primarySoft`. Fill per the health mapping.
- Centre: `onTrack of total` in Nunito Black 28 `text`, with caption `budgets on track` `muted` below.
- Card: ring left, list right. Up to 3 rows in `sortByHealth` order (over, watch, on-track, then name): 10 px dot, name `callout` with `numberOfLines={1}` and ellipsis, health word `caption` in the mapping's word colour. When total > 3, a 4th row `+{total − 3} more` in `caption` `primaryText`.

**ProgressBar**
- `minHeight` 14, radius pill, track `primarySoft`. Fill `fillOk`, `fillWatch` or `fillOver` from the API `status`.
- Over: a 2 px `danger` cap (kept).
- Pace tick: 2×20 `primary`, radius 1, vertically centred.

**Quick action tile**
- `minHeight` 96, flex 1, gap 12, radius 20, lip 4.
- 48 px icon tile with radius 14.
- Label Nunito ExtraBold 13, centred, `numberOfLines={2}`, `adjustsFontSizeToFit`, `minimumFontScale` 0.85. Visible labels stay short (`New`, `Upload`, `Insights` / `Import CSV`, `Budgets`); the accessible names are the full strings.

**CelebrationSheet**
- BottomSheet with no title bar, centred content.
- `Clink cheer` at 140, title `title1`, body `body` `muted`, primary Button `Nice` (lg).

**RowActionsSheet**
- BottomSheet titled with the description (title2, 1 line, ellipsis).
- Three lg buttons: `Edit` (secondary), `Change category` (secondary), `Delete` (danger outline).

**Swipe panes**
- Width 80, full row height, radius 0 (inside the ListGroup).
- `renderRightActions` (swipe left) = `swipe-delete`, `dangerSolid` bg; `renderLeftActions` (swipe right) = `swipe-category`, `primary` bg.
- Icon 22 over label `caption` ExtraBold, in `onDanger` / `onPrimary`.
- Icon scale 0.6 → 1 as the drag goes from 0 to 80.

**EmptyState**
- Clink 160 (120 under 360 width), message `title2` centred, hint `body` `muted`, max width 320, primary Button (only when `onAction` is given).

### 8.7 Logo: "Line M" (decision, chosen by the user on 2026-12-02 over Slot Coin)

An enterprise-grade monogram: one continuous, rounded "M" stroke in a violet-to-cyan gradient on a deep navy tile. No coin, no gold. The SVG below is the source of truth.

`assets/brand/logo-full.svg`, `viewBox="0 0 1024 1024"`, elements in this order:

1. `<defs>`:
   - `<linearGradient id="logo-bg-grad" x1="0" y1="0" x2="1" y2="1">` stops `#0B1020` (0) and `#1A1F3D` (1).
   - `<linearGradient id="logo-m-grad" x1="0" y1="0" x2="1" y2="0">` stops `#6366F1` (0), `#8B5CF6` (0.5) and `#22D3EE` (1).
   - `<filter id="logo-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000000" flood-opacity="0.45"/></filter>`
2. `<rect x="0" y="0" width="1024" height="1024" fill="url(#logo-bg-grad)"/>` (`id="logo-bg"`). No corner radius; the OS masks the corners.
3. `<path id="logo-m" d="M290 720 V340 L512 560 L734 340 V720" fill="none" stroke="url(#logo-m-grad)" stroke-width="112" stroke-linecap="round" stroke-linejoin="round" filter="url(#logo-shadow)"/>`
4. `<circle id="logo-dot" cx="734" cy="340" r="56" fill="#22D3EE"/>` (the bright cap on the rising right stroke).

Variants:
- `logo-foreground.svg` (Android adaptive foreground): transparent background; the M and dot scaled by **0.75** about (512, 512), written as explicit values (no `transform`), same gradient and filter defs:
  - `<path id="logo-m" d="M345.5 668 V383 L512 548 L678.5 383 V668" … stroke-width="84" …/>`
  - `<circle id="logo-dot" cx="678.5" cy="383" r="42" fill="#22D3EE"/>`
  The Android safe circle has radius 313 about (512, 512). The farthest painted point is the bottom-left cap: distance from (512, 512) to (345.5, 668) is 228.1, plus the 42 px half-stroke = 270.1 < 313 (UI-003 safe-zone test; the shadow is ignored).
- `logo-monochrome.svg`: transparent, the scaled foreground path only, `stroke="#FFFFFF"`, no gradient, no filter, no dot.
- `logo-small.svg` (favicon and in-app sizes under 48), `viewBox="0 0 48 48"`, no filter:
  - `<rect x="0" y="0" width="48" height="48" rx="10" fill="url(#logo-bg-grad)" id="logo-bg"/>`
  - `<path id="logo-m" d="M13.5 34 V16 L24 26.5 L34.5 16 V34" fill="none" stroke="url(#logo-m-grad)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`
  - `<circle id="logo-dot" cx="34.5" cy="16" r="3" fill="#22D3EE"/>`
- `splash.svg`: elements 3–4 of `logo-full` (with defs) on transparent, `viewBox="212 230 600 600"`. Splash backgrounds `#0B1020` in light and dark; the same image is used for both.
- In-app `Logo` (`components/brand/Logo.tsx`, react-native-svg): react-native-svg does not render `filter`, so the in-app logo omits the shadow; everything else matches. `variant="full"` uses `logo-full` geometry (viewBox `0 0 1024 1024`) at size ≥ 48 and `logo-small` (viewBox `0 0 48 48`) below. `variant="mark"` always uses `logo-small` geometry without the `logo-bg` rect, so the gradient M sits directly on the surface. Gradient ids come from `useId()`. `decorative` hides it from assistive technology (Home passes it; AuthScreen does not).

**Source → PNG mapping** (`npm run icons -w apps/mobile`, output in `apps/mobile/assets/`):

| Output PNG | Source | Size | Colour type | Background |
|---|---|---|---|---|
| `icon.png` (iOS icon, `expo.icon`) | `logo-full.svg` | 1024×1024 | 2 (RGB) | navy gradient from the SVG rect |
| `android-icon-foreground.png` | `logo-foreground.svg` | 1024×1024 | 6 (RGBA) | transparent |
| `android-icon-background.png` | generated solid rect `#0B1020` (no SVG file) | 1024×1024 | 2 (RGB) | navy |
| `android-icon-monochrome.png` | `logo-monochrome.svg` | 1024×1024 | 6 (RGBA) | transparent |
| `splash-icon.png` (light and dark) | `splash.svg` | 1024×1024 | 6 (RGBA) | transparent |
| `favicon.png` | `logo-small.svg` | 48×48 | 6 (RGBA) | navy rounded square |

iOS uses the single icon (§11 Q17). apple-touch-icon and PWA 192/512 icons are out of scope (§7).

Rejected by the user: Slot Coin, Stacked Bars, Wallet Face, Coin Strata, Pocket buddy, Rising M (coin), Piggy, Bars, Ribbon M, Wallet, Up chevrons ("too basic / cheap"; the brief is a modern enterprise look).

### 8.8 AI mark: "Bot Buddy" (decision, chosen by the user on 2026-12-02)

A friendly robot head with a dark visor and two glowing eyes. It reads as "an assistant" without sparkles. `components/brand/AiMark.tsx`, `viewBox="0 0 48 48"`, scaled to `size`. Gradient ids come from `useId()`.

**Token change (part of UI-004):** `aiFrom` / `aiTo` become `#06B6D4` / `#6D5DFC` (light) and `#22D3EE` / `#8B7BFF` (dark), and the UI-001 token test is updated to these values. The Insights gradient border (UI-013) uses them too.

Constant colours inside the mark: lip `#3A1FD1`, visor `#1B1F3B`, eyes `#22D3EE`, antenna stem `aiTo`, antenna ball `#FFC21A` (Gold), done antenna ball `#34E0A1`.

**Regular geometry (size > 18):**
- **Gradient:** `<LinearGradient x1="0" y1="0" x2="1" y2="1">` stops `aiFrom` (0) and `aiTo` (1).
- **Antenna** (`testID="ai-mark-antenna"`): `<Path d="M24 9 V4" stroke=aiTo strokeWidth=3 strokeLinecap="round">` and ball `<Circle cx=24 cy=3.5 r=3>` (`testID="ai-mark-antenna-ball"`).
- **Head lip:** `<Rect x=6 y=11 width=36 height=28 rx=12 fill="#3A1FD1">`.
- **Head** (`testID="ai-mark-head"`): `<Rect x=6 y=9 width=36 height=28 rx=12 fill="url(#g)">`.
- **Visor:** `<Rect x=11 y=15 width=26 height=16 rx=8 fill="#1B1F3B">` (`testID="ai-mark-visor"`).
- **Eyes** (`testID="ai-mark-eye"`, two): `<Rect x=16 y=19 width=5 height=8 rx=2.5 fill="#22D3EE">` and the same at x = 27.
- **Done eyes** (done only, `testID="ai-mark-check"`, replaces the two eyes): happy arcs `<Path d="M15.5 25 q3 -4 6 0 M26.5 25 q3 -4 6 0" stroke="#22D3EE" strokeWidth=2.5 strokeLinecap="round" fill="none">`.
- **State marker:** an empty `<G testID="ai-mark-{state}">`.

**Small geometry (size ≤ 18):** no antenna and no lip; head `<Rect x=3 y=7 width=42 height=34 rx=12>`; visor `<Rect x=8 y=14 width=32 height=20 rx=10>`; eyes `<Rect x=14 y=18 width=7 height=12 rx=3.5>` and x = 27. Thinking animates only the eye slide.

| State | Motion (motion enabled only) |
|---|---|
| idle | At size ≥ 28: blink every 4000 ms (eyes scaleY 1 → 0.1 → 1 over 140 ms). Otherwise static. |
| thinking | Eyes slide translateX −3 → 3 over 900 ms, `easings.inOut`, `withRepeat(-1, true)` (look left/right). Antenna ball opacity 1 → 0.35 → 1 over 1000 ms, repeating. Head bob translateY 0 → −1.5 over 600 ms, `withRepeat(-1, true)`. |
| done | Eyes cross-fade to happy arcs over 150 ms. Head scale 1 → 1.12 → 1 with `springs.pop`. Antenna ball fill → `#34E0A1`. After 1200 ms, a 220 ms cross-fade back to idle, then `onDoneSettled`. |

Sizes: 14 (badges), 18–22 (rows, headers), 24 (consent), 28 (quick action, avatar), 56 (analysing, empty state). With motion disabled: thinking shows the static mark, and done shows the happy eyes at once.

Accessibility: unchanged. `decorative` is required whenever the parent already has text that names the AI surface (Badge, InsightsCard header, insights summary head, AiConsent, labelled `Thinking`, IconButton/QuickAction/SettingRow with their own labels). Otherwise AiMark carries `AI` / `Thinking` / `Done`.

Rejected by the user: Neural Coin, Aura orb, Circuit coin, Orbit knot.

### 8.9 Mascot: Clink

`components/brand/Clink.tsx`, `viewBox="0 0 240 240"`. Sleek flat-3D coin, no outlines (redesigned 2026-12-02 after the user rejected the outlined coin). `K` = `clinkInk` `#111418` in both schemes for every feature stroke and fill. Feature strokes are 7 px with round caps unless stated.

- **Ground shadow:** `<Ellipse cx=120 cy=226 rx=70 ry=8 fill="#0B1020" opacity=0.08>` (light only; omitted in dark).
- **Body lip:** `<Circle cx=120 cy=130 r=92 fill="#D99100">`.
- **Body** (`testID="clink-body"`): `<Circle cx=120 cy=120 r=92 fill="url(#clink-grad)">`, a `RadialGradient` cx 0.38 cy 0.3 r 0.85 with stops `#FFE27A` (0), `#FFC21A` (0.6), `#F0A500` (1). No stroke. Gradient id from `useId()`.
- **Inner rim:** `<Circle cx=120 cy=120 r=76 fill="none" stroke="#FFFFFF" strokeOpacity=0.35 strokeWidth=3>`.
- **Shine:** `<Path d="M64 84 A70 70 0 0 1 100 54" stroke="#FFFFFF" strokeOpacity=0.7 strokeWidth=8 strokeLinecap="round" fill="none">`.
- No cowlick, no feet, no blush.
- **Idle eyes** (replace the idle row's ellipses below): `<Rect x=88 y=98 width=18 height=26 rx=9 fill=K>` and x = 134; catchlights `Circle r=3.5 #FFFFFF` at (100,105) and (146,105). Idle mouth: `M104 146 Q120 160 136 146` stroke K 7. Cheer eyes: `M86 112 Q97 96 108 112` and `M132 112 Q143 96 154 112`; cheer mouth `M100 140 H140 Q140 168 120 168 Q100 168 100 140 Z` fill K. Other moods keep the table's shapes, drawn with stroke width 7 in K.

Moods:

| Mood | Eyes | Mouth / extras | Motion |
|---|---|---|---|
| idle | `Ellipse` (96,118) and (144,118) rx 7 ry 10 fill K; catchlights `Circle r=2.5 #FFFFFF` at (98,114) and (146,114) | smile `M108 148 Q120 160 132 148` stroke K 4 (`clink-mouth-smile`) | breathe scaleY 1 → 1.03 over 2400 ms `inOut` loop; blink every 5 s (eyes scaleY 1 → 0.1 → 1, 120 ms) |
| cheer | arcs `M88 122 Q96 110 104 122`, `M136 122 Q144 110 152 122` stroke K (`clink-eyes-arc`) | D-mouth `M104 144 H136 Q136 168 120 168 Q104 168 104 144 Z` fill K; 3 gold dots r 4 `#FFC21A` stroke K 2 at (40,60), (200,56) and (214,110) | jump translateY 0 → -24 → 0 with `springs.bounce`; rotate -6° → 6° → 0 twice |
| sleepy | lines `M88 120 H104`, `M136 120 H152` stroke K (`clink-eyes-line`) | `Circle (120,152) r 4` fill K; a "z" `Text` Nunito Black 20 at (178,64) fill K | z translateY 0 → -20 and opacity 1 → 0, 1800 ms loop |
| oops | crosses `M89 112 L103 126 M103 112 L89 126` and the same at +48 x, stroke K (`clink-eyes-x`) | `Ellipse (120,154) rx 8 ry 10` fill K | rotate -10° → 10° → 0 spring, once |
| worried | idle eyes plus brows `M86 100 L104 94`, `M154 100 L136 94` stroke K (`clink-brows`) | wavy `M106 154 Q113 148 120 154 Q127 160 134 154` stroke K; sweat drop `M172 80 q6 10 0 14 q-6 -4 0 -14 Z` fill `#7CC4FA` | shiver translateX ±2, 4 cycles of 60 ms, once |

**State → art map** (FR-7 refers to this table):

| State | Art | Size | Screens |
|---|---|---|---|
| Empty list | Clink sleepy | 160 (120 under 360 width) | Transactions (no rows in month), Budgets (no budgets), Accounts (no accounts), Categories, Recurring, Banks, Home empty month |
| Search or filter with no results | Clink sleepy | 120 | Transactions `?q=` / `?category=` |
| Load error (InlineRetry) | Clink oops | 96 | every screen using `InlineRetry` (Home, Transactions, Budgets, Accounts, Insights, Banks) |
| Network failure on a mutation | none (danger toast) | n/a | all forms |
| AI unavailable (`AI_UNAVAILABLE` 503) | AiMark, no Clink | 56 | Insights empty states (`insights.tsx:398`, `:412`, `:419`), Smart import unavailable |
| Smart import failed | Clink oops | 96 | `smart-import.tsx` error state |
| Success (auth) | Clink cheer | 120 | signup "Check your email", forgot-password sent, reset-password changed |
| Celebration | Clink cheer | 140 | CelebrationSheet |
| Import success (≥ 1 imported) | Clink cheer | 96 | `/import` result |
| Nothing new (0 imported, all duplicates) | Clink idle | 96 | `/import` result |
| Over budget | Clink worried | 56 | Budgets `budget-worried` strip |

### 8.10 Screen states

Loading skeletons are blocks in `surface2` with the radius of the element they stand for, opacity 0.6 → 1 pulse (900 ms) with motion on and static under reduced motion (no shimmer). Error = `InlineRetry` (Clink oops 96, `Couldn't load {what}.`, `Retry`) unless stated.

| Screen | Loading | Empty | Sparse (1 item) | Populated | Error | Long content |
|---|---|---|---|---|---|---|
| Home | hero skeleton 28-radius block 160 tall + 3 tile blocks 96 tall; previous month dims to opacity .4 while switching (existing) | EmptyState sleepy `No transactions in {Month YYYY}` + unique `Add transaction` | hero + 1 legend row; ring `1 of 1` if one budget | §UI-008 order | InlineRetry `summary` | legend and ring list capped (ring 3 + `+n more`); category names 1 line |
| Transactions | 6 row skeletons 64 tall, radius 20 group card | EmptyState sleepy; search: sleepy 120 `No transactions match "{q}"` + `Clear search` | one group with total | groups with `group-total` | InlineRetry `transactions` | descriptions 1 line ellipsis; `Load more` (unchanged) |
| Budgets | hero skeleton + 3 bar row skeletons | EmptyState sleepy `No budgets yet` + `Set a budget` | 1 row, no worried strip unless over | rows + worried strip | InlineRetry `budgets` | category names 1 line |
| Accounts | 3 row skeletons 64 tall | EmptyState sleepy (existing copy) | 1 account | list | InlineRetry `accounts` | names 1 line |
| Insights | `insights-thinking` (AiMark thinking, `Looking at your month…`) | AiMark 56 empty states (existing copy) | 1 tip | summary + tips | AiMark 56 `Insights aren't available right now.` | tips wrap; summary unbounded body text |
| Settings | none (static) | n/a | n/a | sections | n/a | labels 1 line |
| Import (`/import`) | `Button loading` on import | n/a | result with cheer or idle | result | inline `ErrorText` (existing copy) | file name 1 line ellipsis |
| Smart import | analysing path (UI-012) | n/a | 1 review row | review rows | Clink oops 96 + existing copy | review list scrolls; descriptions 1 line |
| Auth | `Button loading` | n/a | n/a | form | inline error text + error haptic | n/a |
| Streak sheet | not openable before data (chip hidden) | `current` 0 copy `Log a transaction today to start a streak.` | 1-day copy | 7 circles | chip hidden, sheet unreachable | n/a |

## 9. Technical Considerations

- **Base branch:** stories branch from `v2-smart-import-redesign` (HEAD 4c1abca), which is not yet merged to `main`.
  - Per-story branches are named `ui-001-tokens`, `ui-002-primitives`, `ui-002b-toast`, and so on.
  - A full-build run uses the single branch `v2-ui-build` with one commit per story (`UI-00X: <title>`) and one draft PR into `v2-smart-import-redesign`. Never merge.
  - Progress is tracked in `tasks/progress.md` under a new `## v2 UI (prd-playful-redesign)` heading.
- **Dependencies:** use `npx expo install` (SDK 58 pins) in `apps/mobile` for `react-native-svg`, `expo-font`, `@expo-google-fonts/nunito`, `expo-splash-screen` and `react-native-gesture-handler`. Check the versioned SDK 58 docs (`apps/mobile/AGENTS.md`). After each addition, `npx expo install --check`, `npx expo-doctor` and `npm run export:web -w apps/mobile` must pass (criteria in UI-001, UI-003, UI-004, UI-009b). `@resvg/resvg-js` is a devDependency used only by `scripts/build-icons.mjs`; if it fails to install, commit hand-exported PNGs and report it.
- **Native rebuild:** the splash plugin, the adaptive icon, gesture handler and the font config change native code. The APK workflow must produce a new build, because OTA alone is not enough.
- **Gesture handler:** wrap the root in `GestureHandlerRootView` (`app/_layout.tsx`). Swipe rows set `activeOffsetX` ±12 so vertical scroll wins.
- **SVG on web:** `react-native-svg` renders DOM SVG. Gradient ids must be unique per instance (`useId`). `useAnimatedProps` on SVG works with Reanimated 4 on web. If an animated prop does not update on web, fall back to animating a wrapping `Animated.View` transform, and report it.
- **Stack animations on web:** react-native-screens does not animate stack transitions on web, so slide transitions are verified only on Android (NOT RUN here) and by the screen-options component test.
- **Fonts:** the splash is held until fonts load or 3000 ms pass. On web, fonts load through `useFonts` (@font-face). UI-001 measures `tabular-nums` on web and records the outcome; Android is checked when an emulator is available.
- **Lint:** both new rules live in the root `eslint.config.mjs` as file-scoped `no-restricted-syntax` entries (`Literal[value=/^#[0-9a-fA-F]{3,8}$/]` and `Literal[value="sparkles"]`).
- **Jest:** motion is always off. Tests that need motion wrap the tree in `MotionOverride value={true}`. Extend `test/reanimated-mock.ts` as listed in §4. Haptics are asserted through the existing `expo-haptics` mock.
- **Streak API (conditional on §11 Q0):**
  - The query is `SELECT DISTINCT (created_at AT TIME ZONE $tz)::date FROM transactions WHERE user_id = $1 AND source IN ('manual','csv','smart') AND created_at <= $now AND created_at > $now - interval '400 days'`.
  - It goes through a repository and is user-scoped like every other query.
  - The zone is validated against `Intl.supportedValuesOf("timeZone")` plus `UTC` and passed as a bound parameter, never interpolated.
  - The existing `transactions_user_date_idx` is on `date`, not `created_at`. At personal scale (hundreds to low thousands of rows) a scan per user is fine. No index migration.
  - The client caches the result with React Query and a 30 s stale time, and invalidates it after any transaction create, delete or import commit.
  - Why a route rather than a client-side streak: the client only holds the selected month's transactions, so imports or entries outside that month (and `created_at`, which the list does not expose) would be missed.
- **Deferred delete:** client-only. A pending delete is flushed on unmount of the Transactions screen, and on `AppState` changing to `background`.
- **No production changes:** these stories change no server config. Deploy only after review, by the existing process.

## 10. Success Metrics

- No Expo placeholder asset ships (UI-003 blob-hash check). The icon, splash and favicon are recognisably the same coin in a side-by-side check by the user.
- The user rates the redesign as "not boring" on the next review of the web build and the APK. This is a yes or no from the user.
- Logging habit (if §11 Q0 = yes): the user's streak reaches 7 days within the first two weeks after release (read from `GET /api/streak`).
- Swipe or long-press is used for at least half of transaction deletes and recategorisations in the first month. This is observable only anecdotally; there is no analytics (§11 Q12).
- No regressions: all 18 pre-existing mobile test files pass unchanged in their locked assertions, and the v1 `[browser]` paths (`Spent €1,200.30` on `/?month=2026-11`, Groceries 6 rows, `€20.50 over`, CSV `6 imported · 0 duplicates · 2 skipped (pending or reverted)`) still pass.

## 11. Open Questions

Assumptions are marked **(assumed)**. Please confirm or change before UI-001.

0. **Is a new API route acceptable for the streak (assumed yes)?** `GET /api/streak` is backend work in a UI PRD (route, service, `now` injection in the app factory). The alternative is to defer the streak to a later PRD: then UI-007, the `streak-chip` in UI-008 and the streak celebration in UI-010 are skipped, and UI-001 to UI-006 and UI-015 ship unchanged. A client-only streak from the loaded month was rejected because it misses entries outside the selected month (§9).
1. **Logo concept: decided by the user, Line M (§8.7).** Closed.
2. **AI mark concept: decided by the user, Bot Buddy (§8.8).** Closed.
3. **Palette direction (assumed: Grape + Gold on warm cream).** The alternative is the Armirana earthy direction: warm browns (`#1d1814`, `#f3ece0`), one hot orange accent `#f26a1b`, and moss/clay for income and expense. That is more distinctive but less "Duolingo-playful". Which do you prefer?
4. **Font (assumed: Nunito).**
   - UI-001 measures whether Nunito honours `tabular-nums` on web. If not, amounts keep the system font with `tabular-nums`, while all other text uses Nunito (assumed acceptable).
   - Alternatives: Baloo 2 (max 800) and Fredoka (max 700).
5. **The locked light `transfer` colour `#8A8F98`** is 3.25:1 on white and 3.19:1 on cream, below 4.5:1. Unlocking it means changing `TransactionRow.test.tsx` (proposal: `#6B7280`, 4.83:1). Keep it locked (assumed) or change it?
6. **Which transactions count for the streak (assumed: `manual`, `csv`, `smart`; bank sync excluded because it happens without the user).** Should a single import of a month's statement count as one "logged day"? (Assumed yes.)
7. **Streak freeze** (one missed day per 7 forgiven): left out to keep the rule simple (assumed). Add it?
8. **Sounds** (coin, chime, pop, off by default): left out (assumed). They need `expo-audio` and three audio assets. Want them in a later story?
9. **Achievements and badges:** a 12-badge grid derived from existing data (first import, 7-day streak, month under budget and so on) is feasible without new tables. Left out to keep this PRD shippable (assumed). Add it as UI-017?
10. **Onboarding path** (a vertical path: add account → 3 transactions → first budget → smart import → insights): left out (assumed). Add it?
11. **Greeting with a name:** `/api/me` has only the email, so the greeting stays generic. Add a display name field (that needs a migration)? (Assumed no.)
12. **Analytics:** there is none, so the success metrics on gesture use are anecdotal. Is that acceptable? (Assumed yes.)
13. **Icon rendering tool:** the assumption is a dev-only `@resvg/resvg-js` dependency for deterministic SVG → PNG. The alternative (and the fallback if it fails to install) is to commit hand-exported PNGs with no script.
14. **Deferred delete for 5 s (assumed)** versus immediate delete plus re-create on Undo. Re-create would change the id and `created_at`, so deferral was chosen.
15. **Branch base (assumed `v2-smart-import-redesign`):** should this wait until that branch is merged to `main`?
16. **Cut extras, add later?** A manual theme override (System / Light / Dark, which changes `useScheme` and the web `html` background), an About / version row, and a typed word-by-word Ask answer reveal were cut as scope creep (§7). Add any of them in a later story? (Assumed no.)
17. **iOS 18 home-screen icon variants (assumed: single light icon).** The alternative is `ios.icon: {light, dark, tinted}` with `icon-dark.png` (coin on transparent / `#14122B`) and `icon-tinted.png` (the monochrome geometry in greyscale), both 1024 px from `npm run icons`. iOS will otherwise auto-tint the Grape square, which may look muddy.
18. **Short visible quick-action labels:** the tiles keep the existing short visible labels (`New`, `Upload`, `Insights`) with full accessible names. Do you want longer visible labels (for example `Upload statement`)? (Assumed no.)

## 12. Verification Checklist

### Per-change coverage

**Change 1: Colour tokens and Nunito type (UI-001)**
- [ ] **Frontend:** body background `#FFFDF7` (light) and `#14122B` (dark); `home-spent` on `/?month=2026-11` uses `Nunito_900Black` (or the system font, per the recorded tabular-nums decision).
- [ ] **Validation:** `theme.test.ts` asserts every §8.2 text pair ≥ 4.5:1 and non-text pair ≥ 3:1. The lint rule rejects raw hex in `apps/mobile/{app,components,lib}` non-test files.
- [ ] **Backend storage:** N/A, client-only.
- [ ] **Round-trip:** N/A. Font fallback after 3000 ms is tested with fake timers.
- [ ] **Edge cases:** fonts fail (`[false, null]`); the four locked light colours are unchanged; the 5 non-test hex literals moved; test files keep literal hex.
- [ ] **User scoping:** N/A, no data.

**Change 2: Chunky primitives (UI-002)**
- [ ] **Frontend:** face and lip colours per variant; `minHeight` 56/48/39; the Card has no shadow; `outlineStrong` control borders.
- [ ] **Validation:** a disabled button does not fire or vibrate; `Enter an amount` triggers the error haptic.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** N/A.
- [ ] **Edge cases:** loading width is stable; font scale 2 leaves no fixed `height`; web press transform `matrix(1, 0, 0, 1, 0, 4)`; web focus ring 3 px with 2 px offset.
- [ ] **User scoping:** N/A.

**Change 2b: Toast (UI-002b)**
- [ ] **Frontend:** tone icons, action label colour.
- [ ] **Validation:** N/A.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** FIFO queue; the action dismisses the toast.
- [ ] **Edge cases:** string API unchanged at all call sites; reduced motion fades only.
- [ ] **User scoping:** N/A.

**Change 3: Logo and platform assets (UI-003)**
- [ ] **Frontend:** `app-logo` on `/login` (72, labelled) and Home (28, decorative); the favicon is served.
- [ ] **Validation:** SVG element text matches §8.7; safe zone ≤ 313 px; PNG dimensions and colour types are correct; no placeholder blob remains.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** `npm run icons` is deterministic (no git diff on a second run).
- [ ] **Edge cases:** size < 48 uses the 48 viewBox; `mark` has no background rect; dark splash background `#14122B`; Android monochrome (NOT RUN).
- [ ] **User scoping:** N/A.

**Change 4: AI mark (UI-004)**
- [ ] **Frontend:** `ai-mark` at all 13 former sparkles glyph sites plus the `Thinking` default (UI-004 table).
- [ ] **Validation:** lint rejects `"sparkles"` in app, components and lib; grep returns 0; types reject `variant="sparkles"`.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** thinking → done → idle with `onDoneSettled` at 1420 ms.
- [ ] **Edge cases:** motion off shows a static mark and an instant check; size 14 small geometry; decorative marks never announce; unique gradient ids on web.
- [ ] **User scoping:** N/A.

**Change 5: Clink and states (UI-005)**
- [ ] **Frontend:** moods render the identifying parts; EmptyState and InlineRetry use them; `clinkInk` features in both schemes.
- [ ] **Validation:** N/A (no input).
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** an error state followed by Retry shows the data (API stop/start in the browser).
- [ ] **Edge cases:** 120 px under 360 width; decorative for screen readers; EmptyState without `onAction` renders no button; the unique `Add transaction` on the empty Home.
- [ ] **User scoping:** N/A.

**Change 6: Tab bar and transitions (UI-006)**
- [ ] **Frontend:** five tabs, exactly one active pill, icon sizes.
- [ ] **Validation:** N/A.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** deep link `/settings/banks?connected=1` still lands on Banks.
- [ ] **Edge cases:** motion off uses a 150 ms fade on every screen; slides only on native (NOT RUN); Maestro tab labels unchanged (NOT RUN).
- [ ] **User scoping:** N/A.

**Change 7: Preferences (UI-015)**
- [ ] **Frontend:** `Motion and haptics` section with `Haptics` and `Reduce motion` switches.
- [ ] **Validation:** a corrupted stored prefs value loads the defaults.
- [ ] **Backend storage:** SecureStore `prefs.v1` (native) and localStorage (web). There is no server storage.
- [ ] **Round-trip:** Reduce motion on → reload → still on (browser).
- [ ] **Edge cases:** localStorage throws (private mode) → defaults, no crash; Haptics off means zero haptic calls; Reduce motion on means one recorded `home-spent` value.
- [ ] **User scoping:** per device, not per user. On the same device, both users share the prefs, which is acceptable for motion and haptics settings (stated).

**Change 8: Streak API and chip (UI-007, conditional on Q0)**
- [ ] **Frontend:** `streak-chip` text, labels and face for 4/true, 4/false and 0; `StreakCoin` glyph (no flame); the sheet with 7 labelled days and its copy.
- [ ] **Validation:** `tz=Mars/Base` → 422 `Unknown time zone`; no session → 401.
- [ ] **Backend storage:** reads `transactions.created_at` and `source`; no writes, no new table.
- [ ] **Round-trip:** add a transaction → the streak query is refetched (recorded second GET).
- [ ] **Edge cases:**
  - time zone boundary (16 Nov 23:30Z counts as 17 Nov in Ljubljana);
  - today not logged (clock 21 Nov → 4, `todayLogged` false);
  - gap (clock 22 Nov → 0);
  - bank source excluded;
  - future `created_at` ignored;
  - API 500 hides the chip.
- [ ] **User scoping:** Bor's rows never count for Ana; Bor gets his own `current` 1.

**Change 9: Home ring and layout (UI-008)**
- [ ] **Frontend:** section order; hero lip; 3 quick tiles with exact labels; ring `1 of 2`, `fillOver`, 50%; side list over first.
- [ ] **Validation:** `budgetHealth` order (`over` first; `(6100, 6000, 30, 30)` → over; `spent == budget` is on track).
- [ ] **Backend storage:** N/A (uses the existing `/api/budgets` and `/api/summary`).
- [ ] **Round-trip:** ring tap → `/budgets` November → `€16.00 over`.
- [ ] **Edge cases:** no budgets (October, or empty items) means no ring; 5 budgets → 3 rows + `+2 more`; 1 budget → `1 of 1`; 320 px labels not clipped; locked totals strings; unique `Add transaction`.
- [ ] **User scoping:** covered by the existing budgets and summary API isolation tests (unchanged).

**Change 10: Day totals, actions sheet and undo (UI-009a)**
- [ ] **Frontend:** `group-total` `−€42.50` (2 Nov), `+€2,500.00` (1 Nov), `−€113.03` (15 Nov), none on 8 Nov; actions sheet.
- [ ] **Validation:** bank rows have no Delete; the deferred DELETE returning 500 restores the row with a danger toast.
- [ ] **Backend storage:** `PATCH /api/transactions/:id {categoryId}` persists (`category_source = "user"`); `DELETE` only after 5000 ms.
- [ ] **Round-trip:** delete → Undo → no DELETE; delete without undo → reload → 19 rows; Eating out filter 3 → 2.
- [ ] **Edge cases:** flush on unmount or background; web right-click.
- [ ] **User scoping:** PATCH and DELETE on another user's id return 404 (existing `isolation.test.ts`, re-run).

**Change 10b: Swipe and screen-reader actions (UI-009b)**
- [ ] **Frontend:** `swipe-delete` (`#C62828`, white label) via `renderRightActions`; `swipe-category` (Grape) via `renderLeftActions`; new-row flash.
- [ ] **Validation:** no `swipe-delete` on bank rows.
- [ ] **Backend storage:** same deferred DELETE as UI-009a.
- [ ] **Round-trip:** swipe-delete `Market stall` → Undo → reload → 20 rows.
- [ ] **Edge cases:** vertical scroll not blocked; screen-reader `delete` action; swipe haptic (NOT RUN).
- [ ] **User scoping:** as UI-009a.

**Change 11: Add-transaction celebration (UI-010)**
- [ ] **Frontend:** amount field Nunito Black 44; Expense/Income label and colours; celebration copy `3-day streak!`.
- [ ] **Validation:** locked form roles unchanged; empty amount shows the error and the error haptic.
- [ ] **Backend storage:** existing `POST /api/transactions` (unchanged).
- [ ] **Round-trip:** Coffee €4.50 today → `/budgets` current month `€55.50 left`; Coffee €4.50 on 2026-11-20 → `/budgets?month=2026-11` → `€20.50 over`.
- [ ] **Edge cases:** non-milestone (3 → 4) shows no sheet; the same milestone twice in one session shows the sheet once; motion off shows the sheet without confetti; web uses 40 particles.
- [ ] **User scoping:** N/A beyond existing API tests.

**Change 12: Budgets health (UI-011)**
- [ ] **Frontend:** `budget-health` `On track` / `Over`; the `budget-worried` strip copy; pace tick only in the current month; hero `€44.00 left`.
- [ ] **Validation:** a budget of 0 shows `Budget must be greater than 0` and the error haptic.
- [ ] **Backend storage:** existing `PUT /api/budgets` (unchanged).
- [ ] **Round-trip:** Groceries 250 → save → width `96%`, `On track`.
- [ ] **Edge cases:** locked widths `80%` / `100%` / `74%`; no over means no strip.
- [ ] **User scoping:** existing budget isolation tests.

**Change 13: Import celebrations and the AI-suggested state (UI-012)**
- [ ] **Frontend:** `clink-cheer` on 6 imported; `clink-idle` on a re-import; the analysing path; 2 dashed `ai-suggested-chip` for `generic-bank.csv`.
- [ ] **Validation:** N/A beyond the existing import validation (`Pick the account the statement belongs to`).
- [ ] **Backend storage:** existing import routes (unchanged).
- [ ] **Round-trip:** CSV imported twice → `0 imported · 6 duplicates · 2 skipped (pending or reverted)`.
- [ ] **Edge cases:** motion off means no confetti; editing the category clears the local `categorySource` and the chip turns solid.
- [ ] **User scoping:** existing import isolation.

**Change 14: Insights restyle (UI-013)**
- [ ] **Frontend:** gradient border, gold tip numbers, chunky suggestion pills.
- [ ] **Validation:** existing ask error copy `Couldn't get an answer. Try again.`
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** `Where can I save?` → `You spent €650.00 on Housing in November 2026.` (mock provider).
- [ ] **Edge cases:** `AI_UNAVAILABLE` empty state with AiMark 56.
- [ ] **User scoping:** existing insights tests.

**Change 15: Auth screens (UI-014)**
- [ ] **Frontend:** logo, heading and copy unchanged.
- [ ] **Validation:** a wrong password shows `Wrong email or password`, the error haptic and the shake (motion on); pathname stays `/login`.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** log in → Home; relaunch stays logged in (Maestro, NOT RUN).
- [ ] **Edge cases:** motion off means a static heading.
- [ ] **User scoping:** N/A.

**Change 16: Accessibility and parity (UI-016)**
- [ ] **Frontend:** no horizontal scroll at 390 and 1280; focus rings; keyboard context menu.
- [ ] **Validation:** hit target ≥ 48 for each primitive; `BADGE_TONES` × schemes contrast ≥ 4.5.
- [ ] **Backend storage:** N/A.
- [ ] **Round-trip:** N/A.
- [ ] **Edge cases:** reduced motion across 7 screens (sheets and toasts opacity only); computed contrast sweep in dark and light with only the listed exceptions.
- [ ] **User scoping:** N/A.

### Test data setup

- [ ] **Seed:** `docker compose -f deploy/compose.dev.yml up -d` (through `sg docker -c "…"` in this session) → `npm run seed:dev -- --reset`. It creates Ana, Bor and `unverified@example.test` exactly as in `tasks/prd-money-tracker-v1.md` §12 (from `packages/core/fixtures/dev-seed.ts`). Never seed production.
- [ ] **Divergent data:**
  - November has 20 rows; the Groceries filter shows 6; Eating out shows 3 (2 after deleting Starbucks).
  - Ring `1 of 2` (Groceries on track, Eating out over); Budgets hero `€44.00 left`.
  - Day totals differ per day (`−€42.50`, `+€2,500.00`, `−€113.03`, none on 8 Nov).
  - October has no budgets, so no ring; October spend `Spent €24.98`.
  - Months after November 2026 have no rows (Home shows the empty state; Eating out shows `€55.50 left` after a €4.50 coffee).
- [ ] **Streak data (if Q0 = yes):**
  - Dev seed: all `created_at` = seed time, so the browser shows streak `1`.
  - API tests adjust `created_at` and `source` inside `apps/api/test/streak.test.ts` only (Ana: 16 Nov 23:30Z, 18, 19, 20 Nov 08:00Z, the rest 1 Nov; Bor: 20 Nov), with `startSeeded({ now })`.
- [ ] **Edge-case data:**
  - the long Slovenian description `Trgovina z zelo dolgim imenom in posebnimi znaki ČŠŽ & Co. — Ljubljana Center` (ellipsis in RowActionsSheet title, swipe row height);
  - uncategorised `Market stall` (Change category);
  - transfer-only day 8 Nov;
  - a USD account (base-currency day totals; Amazon $129.99 → €113.03 on 15 Nov, so that group total is `−€113.03`).
- [ ] **Multi-user data:** Bor's 5 November rows (`Mercator −€99.00`, `Amazon −€15.00`) must never appear for Ana, in the list or in the streak.
- [ ] **AI:** run the API with `AI_PROVIDER=mock` (1500 ms delay) for the Insights and Smart import browser checks, after `npm run seed:dev -- --reset` so no insight is cached. Files: `packages/core/fixtures/revolut-2026-11.csv` and `apps/api/test/fixtures/generic-bank.csv` (2 AI-categorised rows).
- [ ] **Cleanup:** re-run `npm run seed:dev -- --reset` after every browser flow that deletes, imports or changes budgets (UI-002b, UI-009a, UI-009b, UI-010, UI-011, UI-012, UI-016).

### Browser end-to-end

- [ ] Test data seeded per the setup above; `npm run api` and `npm run web` (http://localhost:8081) running.
- [ ] Every `[browser]` criterion in UI-001 to UI-016 driven in dev-browser, with the DOM asserted, zero console errors, and network 2xx (or the stated status).
- [ ] **Happy path walkthrough (Ana, light, 390×844):**
  1. `/login` shows the logo → log in → Home shows the decorative logo mark, `streak-chip` `1` (if Q0 = yes), and the current-month empty state `No transactions in December 2026` (or the current month's name).
  2. `/?month=2026-11` → `home-spent` `Spent €1,200.30`, ring `1 of 2`.
  3. Click the ring → `/budgets` shows `€16.00 over` and the worried strip `Eating out is €16.00 over.`
  4. `/transactions?month=2026-11` → `2 Nov` total `−€42.50` → swipe-delete `Market stall` → Undo → 20 rows.
  5. FAB → Coffee €4.50 Eating out 2026-11-20 → `Transaction added` → `/budgets?month=2026-11` → `€20.50 over`.
  6. `/import` CSV into Revolut EUR → `6 imported · 0 duplicates · 2 skipped (pending or reverted)` and `clink-cheer`.
  7. `/insights?month=2026-11` (mock AI, after a re-seed) → `ai-mark-thinking` → summary with the gradient border.
  8. `/settings` → Reduce motion on → reload → still on → `/?month=2026-11` → one recorded `home-spent` value → Reduce motion off.
- [ ] The same walkthrough in dark mode and with `prefers-reduced-motion: reduce`: no `confetti` element, and one recorded `home-spent` value.
- [ ] Screenshots captured as attachments: Home, Transactions (with an open swipe), Budgets, Insights, Login, Settings, and an EmptyState in light and dark, plus the logo and favicon.
- [ ] **Visual parity:** no prototype, because the user asked for no artifacts. Instead, read computed styles and compare against §8. For each screen, report as **matching** or **differing**: section order, copy, type scale (computed font family and size), radii and lips (computed border-radius and lip element heights), colours (hex from computed styles), and the §8.10 empty and loading states.

### Suite gates

- [ ] Targeted tests while iterating: `npm run test -w apps/mobile -- <files>`, `npm run test -w packages/core -- src/streak.test.ts src/budget-health.test.ts`, and `npm run test -w apps/api -- test/streak.test.ts` (Docker via `sg docker -c "…"` for Testcontainers).
- [ ] `npm run test` (all workspaces) passes.
- [ ] `npm run types` passes.
- [ ] `npm run lint` (root `eslint .`) passes, including the new no-raw-hex and no-`sparkles` rules.
- [ ] `npx expo install --check` and `npx expo-doctor` in `apps/mobile` pass.
- [ ] `npm run export:web -w apps/mobile` succeeds (the web bundle builds with svg, fonts and gesture handler).
- [ ] `npm run icons -w apps/mobile` leaves no git diff.
- [ ] `[android]` criteria (UI-003 icon and splash, UI-006 slide and Maestro flows, UI-009b swipe haptic, UI-014 Maestro flow) are reported as **NOT RUN: no Android emulator on this machine**.
- [ ] Each criterion is reported as PASS, FAIL or NOT RUN with evidence (test output, dev-browser assertions), never "looks good". `tasks/progress.md` is updated with one line per UI story (status, commit hash, any NOT RUN or FAIL with the reason, and for UI-001 the tabular-nums measurement).
