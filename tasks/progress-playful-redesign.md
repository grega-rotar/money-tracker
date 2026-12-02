# Playful redesign (prd-playful-redesign) — build progress

Branch `ui-playful-redesign`. One line per story in build order. A new session resumes from the first story that isn't DONE.

| Story | Title | Status | Commit | Notes |
|---|---|---|---|---|
| UI-001 | Design tokens, Nunito font and design lint rules | DONE | (this commit) | Tabular figures (§11 Q4): `home-spent` font Nunito_900Black 44px, `1111` = 102.00 px, `8888` = 102.00 px (equal; also equal with `proportional-nums`) → amounts use Nunito. Root `overrides` pin react-native-reanimated 4.7.1 / react-native-worklets 0.13.0 to clear a pre-existing expo-doctor duplicate. `type.*` carries `maxFontSizeMultiplier` as data in the style object; applying it as a Text prop is left to the components (UI-002/UI-016). `elevation()` is kept until UI-002 moves its call sites. |
| UI-002 | Chunky primitives | NOT STARTED | | |
| UI-002b | Toast tones, actions and queue | NOT STARTED | | |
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
