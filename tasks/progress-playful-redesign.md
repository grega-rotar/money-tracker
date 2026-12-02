# Playful redesign (prd-playful-redesign) — build progress

Branch `ui-playful-redesign`. One line per story in build order. A new session resumes from the first story that isn't DONE.

| Story | Title | Status | Commit | Notes |
|---|---|---|---|---|
| UI-001 | Design tokens, Nunito font and design lint rules | DONE | 12e2d35 | Tabular figures (§11 Q4): `home-spent` font Nunito_900Black 44px, `1111` = 102.00 px, `8888` = 102.00 px (equal; also equal with `proportional-nums`) → amounts use Nunito. Root `overrides` pin react-native-reanimated 4.7.1 / react-native-worklets 0.13.0 to clear a pre-existing expo-doctor duplicate. `type.*` carries `maxFontSizeMultiplier` as data in the style object; applying it as a Text prop is left to the components (UI-002/UI-016). `elevation()` is kept until UI-002 moves its call sites. |
| UI-002 | Chunky primitives | DONE | a83053f | All criteria PASS (browser: held face `matrix(1, 0, 0, 1, 0, 4)`, released `matrix(1, 0, 0, 1, 0, 0)`, focus outline `rgb(91, 61, 245) solid 3px` offset `2px`, 0 console errors, all API 2xx). Shared face + lip `components/Chunky.tsx`; face offset rounded to 0.25 px so the `springs.release` overshoot settles to exactly 0 within 400 ms. Button default size is now `lg` (52 → 56 total); `md` (48) and `sm` (39) also exist. `elevation()` deleted; floating layers use `floating()` from `useTheme()`. Badge `ai` tone leading `AiMark` waits for UI-004. ThemedSwitch is tested directly; no Settings switches exist until UI-015. Test mock `useSharedValue` is now stable across renders. No existing test expectations needed changing. |
| UI-002b | Toast tones, actions and queue | DONE | (this commit) | All criteria PASS (13 tests in `components/Toast.test.tsx`; browser: `[data-testid="toast"]` contains `[role="alert"]` `Budget saved` and `toast-icon-success` in `rgb(18, 184, 134)`, 0 console errors, all API 2xx, re-seeded). `useToast()` takes a string or `{message, tone, action, duration}`; no call site changed. An explicit `tone` wins over the success regex; a string outside the regex is neutral (no icon). FIFO queue: a new toast no longer replaces the visible one. Motion on: enter fade + translateY 16 → 0 over 220 ms, exit fade only 150 ms; motion off: fade 150 ms in, removed at once on expiry. Exported pure `toastAnimatedStyle(opacity, rise, motion)` is what the motion tests assert, because the Jest reanimated mock shows the enter's start frame only. Toast is now full width up to 480 (was a content-width pill). The mobile Jest run's "worker failed to exit gracefully" warning is pre-existing (same on a83053f). |
| UI-003 | App logo | NOT STARTED | | |
| UI-004 | AI mark | NOT STARTED | | |
| UI-005 | Clink mascot and states | NOT STARTED | | |
| UI-006 | Tab bar and navigation feel | NOT STARTED | | |
| UI-015 | Settings: haptics and reduce motion | NOT STARTED | | |
| UI-007 | Logging streak | NOT STARTED | | |
| UI-008 | Home redesign with budget health ring | NOT STARTED | | |
| UI-009a | Transactions: day totals, actions sheet, undoable delete | NOT STARTED | | |
| UI-009b | Transactions: swipe panes, screen-reader actions, row flash | NOT STARTED | | |
| UI-010 | Add-transaction flow with celebratory feedback | NOT STARTED | | |
| UI-011 | Budgets with health states | NOT STARTED | | |
| UI-012 | Import and Smart import celebrations | NOT STARTED | | |
| UI-013 | Insights screen with the AI mark | NOT STARTED | | |
| UI-014 | Auth screens | NOT STARTED | | |
| UI-016 | Accessibility, reduced motion and web parity sweep | NOT STARTED | | |

## Environment notes

- Port 3000 is held by another project on this machine; the browser check ran the API with `PORT=3100` and `API_PROXY_TARGET=http://localhost:3100 npm run web`.
- No Android emulator: every `[android]` criterion is NOT RUN.
