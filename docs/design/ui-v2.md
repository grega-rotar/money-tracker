# Money Tracker UI v2: design system and screen spec

> Note (2026-12-02): §1.1 stays binding. §2 onwards is superseded by §8 of `tasks/prd-playful-redesign.md` wherever they conflict.

Status: spec for the `v2-smart-import-redesign` branch. Scope: `apps/mobile` (Android, iOS, web from one Expo Router codebase).

Direction: a calm, dark-first fintech app in the same family as modern neo-bank and broker apps. That means one huge number per screen, soft layered surfaces instead of borders, round avatars, pill controls and quick, quiet motion. The design is original. It borrows no names, logos, brand colours or icon sets from any real bank or broker.

Principles, in priority order:

1. **One screen, one job.** Each screen answers one question ("How am I doing this month?", "What did I spend on?", "Is this import right?").
2. **Tap, don't type.** Categories, accounts, months and filters are tappable tiles or pills. Typing is only for amounts, descriptions, search and the Ask box.
3. **Plain words.** "You spent €1,200 this month" beats "Expenditure MTD". Keep the existing PRD copy exactly where it exists (see section 1.1 and each screen spec).
4. **Big targets.** Every tappable element is at least 48×48 dp, including its hit slop.
5. **Motion explains, never decorates.** It shows where something came from, what changed and that a tap registered. Everything still works with motion off.

---

## 1. Ground rules for the implementation

### 1.1 Things existing tests depend on (do not break)

| What | Where it is asserted | Rule |
|---|---|---|
| Light `text` `#111418`, `income` `#15803D`, `danger` `#C62828`, `transfer` `#8A8F98` | `TransactionRow.test.tsx`, `BudgetRow.test.tsx` (Jest renders in light mode) | These four **light** values are locked. Dark values may change. |
| `budget-bar-fill` style `width` is `"80%"`, `"100%"`, `"74%"` | `BudgetRow.test.tsx` | Keep a static `width: \`${min(100,percent)}%\`` on the fill. Animate only `transform: scaleX` (section 6). |
| `transaction-amount` has `flexShrink: 0` and the colour rules above | `TransactionRow.test.tsx` | Keep. |
| testIDs `transaction-row`, `transaction-description`, `transaction-label`, `transaction-amount`, `transaction-base-amount`, `uncategorised-dot`, `transaction-group`, `group-header`, `category-segment`, `category-legend-item`, `legend-name`, `trend-month`, `budget-row`, `budget-bar-fill`, `account-row`, `account-name`, `category-row`, `recurring-row`, `bank-row`, `bank-badge`, `import-result` | unit tests and dev-browser checks | Keep every one, on an element with the same meaning. |
| Exact text nodes `Spent €1,200.30`, `Income €2,500.00`, `Net +€1,299.70` | `index.test.tsx`, PRD browser path | Each must stay **one** `Text` whose full text content equals that string. Nested `Text` is allowed because RNTL joins nested children (section 7.1). |
| Count-up numbers | the same tests use `findByText` | Animated numbers render their **final** value at once when motion is off. Motion is always off under Jest (section 6.1). |
| `getByRole("button", { name: "Add transaction" })` on the empty Home | `index.test.tsx` | `getByRole` fails on two matches. Home's quick action must use a different accessible name: `"New transaction"`. |
| Legend tap → `router.push({ pathname: "/transactions", params: { month, category } })` | `index.test.tsx` | The drill-down stays this exact call. |
| `Previous month` / `Next month` buttons and a header with `formatMonth(month)` | screens and tests | `MonthSwitcher` keeps these labels. |
| Form roles: `radio` named by the category or account name, `switch` named `Expense` (checked by default, takes `valueChange`), `checkbox` named `Always categorise "<merchant>" as <Category>`, labels `Amount`, `Description`, `Date`, `Note`, button `Save`, error `Enter an amount` | `TransactionForm.test.tsx` | `CategoryGrid` and `AccountPills` use `accessibilityRole="radio"`. The expense or income toggle stays a real RN `Switch` (section 8.6). |
| Import: radio `Revolut EUR`, button `Choose CSV file`, text `Revolut app → Account → Statement → Excel/CSV`, result `6 imported · 0 duplicates · 2 skipped (pending or reverted)` | `import.test.tsx`, PRD browser path | Keep `/import` as is. Restyle only. |
| Maestro: tab labels `Home`, `Settings`; buttons `Banks`, `Connect a bank`; labels `Email`, `Password`; button text `Log in`; heading `Log in to Money Tracker` | `e2e/*.yaml` | Keep visible text. |
| Tabs `Home`, `Transactions`, `Budgets`, `Accounts`, `Settings` | PRD section 8 | Keep all five tabs and their titles. Insights is a stack screen, not a sixth tab (section 9). |

### 1.2 Dependencies

Checked against `node_modules/expo/bundledNativeModules.json` (Expo SDK 58):

| Package | SDK 58 version | Decision |
|---|---|---|
| `react-native-reanimated` | 4.7.1 | **Use it.** It is Expo-compatible in this SDK. Today it is only hoisted as 4.8.0, an optional peer of `expo-router`, and is not a direct dependency. Install with `npx expo install react-native-reanimated react-native-worklets` inside `apps/mobile` so the versions pin to 4.7.1 / 0.13.0. `babel-preset-expo` adds the worklets plugin on its own. |
| `react-native-worklets` | 0.13.0 | Required by Reanimated 4. |
| `expo-haptics` | ~58.0.8 | Add. Light selection haptics on native only. No-op on web. |
| `expo-image-picker` | ~58.0.10 | Add for Smart Import ("Take a photo", "Choose from photos"). Native only. Web uses the document picker. |
| `react-native-svg`, `expo-linear-gradient`, `expo-blur`, charting libs | — | **Do not add.** Charts stay plain `View` bars, as they are today. The shimmer is a translucent band, not a gradient. |
| Custom fonts | — | None. System font (SF Pro, Roboto, `system-ui` on web) with `fontVariant: ["tabular-nums"]` on every amount. |

Jest: add `require("react-native-reanimated").setUpTests()` to `jest.setup.ts`. Mock `expo-haptics` to no-ops. If Reanimated breaks `npm run web` or Jest, keep the same component APIs in `components/motion/*` and fall back to RN `Animated` with `useNativeDriver: true` (transform and opacity only). Screens import only from `components/motion`, so the swap stays local.

---

## 2. Colour tokens

File: `lib/theme.ts`. Keep the existing keys so current screens compile while they are migrated, and add the new ones. `useColors()` stays. Add `useTheme()`, which returns `{ colors, scheme, space, radius, type, elevation }`. The scheme follows the system (`userInterfaceStyle: "automatic"`, PRD section 8). Design and review in dark first.

| Token | Dark (primary design) | Light | Use |
|---|---|---|---|
| `background` | `#0A0B0E` | `#F4F5F7` | Screen canvas |
| `surface` | `#14161B` | `#FFFFFF` | Cards, list groups, tab bar, sheets |
| `surface2` | `#1C1F26` | `#EEF0F3` | Inputs, unselected pills and tiles, skeleton base |
| `surface3` | `#262A33` | `#E3E6EA` | Pressed state, selected-pill track |
| `text` | `#F3F4F6` | **`#111418`** (locked) | Primary text, expense amounts |
| `muted` | `#9AA1AD` | `#5E6572` | Secondary text and labels (≥ 4.5:1 on `surface` and `background`) |
| `border` | `#262A33` | `#E4E7EC` | Hairlines only (inputs, dividers inside cards) |
| `primary` | `#8B8DFF` | `#4F46E5` | Primary buttons, selected pills, links, spent bars |
| `onPrimary` | `#0B0B1A` | `#FFFFFF` | Text and icons on `primary` |
| `primarySoft` | `#1F2040` | `#EEF0FF` | Active tab indicator, selected tile background |
| `income` | `#4ADE80` | **`#15803D`** (locked) | Income amounts (`+`), income bars |
| `incomeSoft` | `#0F2A1A` | `#E7F6EC` | Income badges, high-confidence badge |
| `danger` | `#F87171` | **`#C62828`** (locked) | Over budget, destructive actions, errors |
| `dangerSoft` | `#2E1416` | `#FDECEC` | Error banners, low-confidence badge |
| `warning` | `#FBBF24` | `#B26A00` | Budget warning (≥ 80 %), medium confidence |
| `warningSoft` | `#2E2410` | `#FFF4E0` | Warning badges |
| `transfer` | `#8A8F98` | **`#8A8F98`** (locked) | Transfers, uncategorised dot and avatar |
| `ai` | `#B79CFF` | `#6D28D9` | Sparkles icon and AI labels only |
| `aiSoft` | `#221A3A` | `#F3EEFF` | Insights card background tint, AI badges |
| `overlay` | `rgba(0,0,0,0.6)` | `rgba(16,24,40,0.35)` | Bottom-sheet backdrop |
| `skeletonHighlight` | `rgba(255,255,255,0.06)` | `rgba(255,255,255,0.65)` | Shimmer band |

Amount colouring (PRD section 8, unchanged): an expense is `text` with a `−` sign, income is `income` with `+`, and a transfer is `transfer` with no sign colour. Never use red for ordinary expenses. Red means over budget or an error.

Chart colours: spent = `primary`, income = `income`. These replace the hard-coded `#008a17` / `#257de0` in `TrendChart.tsx`. Category colours come from the API (`category.color`).

### 2.1 Category styling (`lib/category-style.ts`)

Categories already carry `icon` (Ionicons-style name) and `color` (hex) from `DEFAULT_CATEGORIES` in `packages/core/src/categories.ts`.

- `categoryIcon(icon: string): IoniconName`: use `icon` when it exists in `Ionicons.glyphMap`, then try the `-outline` variant. Fixes: `ellipsis` → `ellipsis-horizontal`, `tag` (the DB default) → `pricetag`. Fallback `pricetag`. Verified: `cart`, `restaurant`, `car`, `home`, `repeat`, `bag`, `heart`, `film`, `airplane`, `cash` exist. `ellipsis` and `tag` do not.
- `categoryTint(color, scheme)`: the icon-circle background is `color` at 16 % alpha in light and 22 % in dark.
- `categoryInk(color, scheme)`: the icon colour is `color` in light, and in dark it is mixed 30 % toward white so dark greens and blues (`#006c10`, `#1b64be`) stay readable on `#14161B`.
- Uncategorised: icon `help`, colour `transfer`. Transfer: icon `swap-horizontal`, colour `transfer`.

---

## 3. Typography

File: `lib/tokens.ts` → `type`. System font. Every number that is money uses `fontVariant: ["tabular-nums"]` so digits don't jitter during count-up.

| Token | Size / line | Weight | Extra | Use |
|---|---|---|---|---|
| `display` | 44 / 50 | 700 | letterSpacing −1, tabular | The one big amount per screen (BalanceHeader) |
| `displaySm` | 32 / 38 | 700 | letterSpacing −0.5, tabular | Account balance in a detail header, import result count |
| `title1` | 28 / 34 | 700 | — | Screen titles (`Heading`) |
| `title2` | 22 / 28 | 700 | — | Month in MonthSwitcher, sheet titles |
| `headline` | 17 / 22 | 600 | — | Card titles, row titles |
| `body` | 16 / 22 | 400 | — | Body text, inputs, row descriptions (500) |
| `callout` | 15 / 20 | 500 | — | Buttons (600), pills, secondary amounts |
| `caption` | 13 / 18 | 500 | — | Row subtitles, legend shares, timestamps |
| `overline` | 12 / 16 | 600 | uppercase, letterSpacing 0.6 | Section labels ("WHERE YOUR MONEY WENT"), group headers |

Rules: two weights per screen besides `display`. No text under 12 px. Allow Dynamic Type up to 1.3× (`maxFontSizeMultiplier={1.3}` on `display` only, so the hero number never wraps).

---

## 4. Spacing, radius, elevation, layout

`lib/tokens.ts`:

- `space`: `xs 4`, `sm 8`, `md 12`, `lg 16`, `xl 20`, `xxl 24`, `x3 32`, `x4 40`.
- Screen gutter is 16 on phones and 24 at widths of 600 or more. Content max width stays 720, centred (as `styles.screen` today). Vertical rhythm between sections is 24. Inside a card it is 12.
- `radius`: `sm 8` (badges), `md 12` (inputs, small tiles), `lg 16` (list groups, buttons), `xl 24` (cards, bottom sheet top corners), `pill 999` (pills, avatars, FAB).
- Touch targets: minimum 48 × 48 dp. Rows are 64 tall. Buttons are 52 tall. Pills are 40 tall plus 4 hit slop. Icon buttons are 44 visible plus 4 hit slop.

Elevation. Dark mode separates by surface lightness, never by shadow. Light mode uses soft shadows:

| Level | Dark | Light (iOS shadow / Android elevation / web boxShadow) | Use |
|---|---|---|---|
| 0 | `background` | flat | Canvas |
| 1 | `surface` | `0 1 2 rgba(16,24,40,0.06)` / 1 | Cards, list groups |
| 2 | `surface2` | `0 4 12 rgba(16,24,40,0.08)` / 3 | Tab bar, sticky footers |
| 3 | `surface` + `overlay` behind | `0 -8 24 rgba(16,24,40,0.12)` / 8 | Bottom sheets, toast |
| FAB | `primary` | `0 6 16 rgba(79,70,229,0.35)` / 6 | Floating action button |

Borders: no borders on cards. Lists become **list groups**: one `surface` card with radius 16 and rows inside, separated by hairlines inset 68 from the left (after the avatar). This replaces the bordered `styles.list` used in every screen today.

---

## 5. Components

New and changed components, with their files. Screens use only these. No ad-hoc `StyleSheet` colours.

### 5.1 Primitives (`components/ui.tsx`, restyled with the same exports)

- **`Screen`**: `background` canvas, gutter 16, `gap` 16. New optional props: `header?: ReactNode` (rendered above the scroll content), `footer?: ReactNode` (a sticky bottom area on `surface` with elevation 2, used by forms and Smart Import review), `fab?: ReactNode`. Pull-to-refresh behaves as today.
- **`Heading`**: `title1`, `accessibilityRole="header"`.
- **`Body`**: `body`, `muted` variant.
- **`TextField`**: label above (`caption`, `muted`) and a filled input (`surface2`, no border, radius 12, height 52, `body`). Focus: a 2 px `primary` ring. Error: a 2 px `danger` ring with `ErrorText` below. `accessibilityLabel={label}` stays (tests use `getByLabelText`). Variant `amount`: input text `displaySm`, tabular, centred, currency symbol prefix in `muted`.
- **`Button`**: height 52, radius 16, `callout` 600, full width by default. Variants: `primary` (`primary` / `onPrimary`), `secondary` (`surface2` / `text`; no outline, which reads cleaner on dark), `danger` (`dangerSoft` / `danger` text; the solid `danger` fill is only on the final destructive confirm), `ghost` (transparent / `primary`). Optional `icon` on the left. Pressed: scale 0.97 (section 6). Loading: the label crossfades to a spinner and the width stays fixed. Keep `accessibilityRole="button"` and `accessibilityLabel={title}`.
- **`LinkText`**: `callout` 600 `primary`, 44 high hit area.
- **`IconButton`** (new): 44 round `surface2`, Ionicon 22, required `accessibilityLabel`.

### 5.2 Layout and navigation

- **`MonthSwitcher`** (`components/MonthSwitcher.tsx`): a pill row `‹  November 2026  ›`. Chevrons are `IconButton`s labelled `Previous month` / `Next month`. The month is `title2` with `accessibilityRole="header"`, and its text is `formatMonth(month)`. A tap on the month opens a bottom sheet with a 12-month grid for the current and previous year. When the month changes, the label slides 12 px in the direction of travel and fades over 180 ms. Replaces the copy-pasted header in Home, Transactions and Budgets.
- **`SegmentedControl`** (`components/SegmentedControl.tsx`): a pill track (`surface2`, radius pill, height 40) with a sliding thumb (`surface` in light, `surface3` in dark, elevation 1). `accessibilityRole="tablist"`, items are `tab`. Used for: Home "Spent / Income", Smart Import review filters, Insights "This month / Last month".
- **`SectionLabel`**: `overline`, `muted`, 8 below and 24 above.
- **`ListGroup`**: the `surface` card described in section 4. Rows get hairline dividers.
- **`Card`**: `surface`, radius 24, padding 20, elevation 1. Optional `onPress`, which makes it a `PressableScale`.
- **Bottom tab bar** (`app/(tabs)/_layout.tsx`): background `surface`, top hairline `border` in light and none in dark, height 64 plus the safe-area inset. Labels `overline`-sized (11/600, not uppercase). Active: filled Ionicon variant plus a `primarySoft` pill (56 × 30) behind the icon that fades and widens in 200 ms. Inactive: `-outline` icon in `muted`. Titles unchanged: `Home`, `Transactions`, `Budgets`, `Accounts`, `Settings`. Icons: `home`, `list`, `pie-chart`, `wallet`, `settings`.
- **`Fab`** (`components/Fab.tsx`): 56 round, `primary`, `add` icon 28 in `onPrimary`, 16 from the right edge and 16 above the tab bar. Hides by sliding down 80 px while the list scrolls down, and returns on scroll up. Used on Transactions only, labelled `Add transaction`.
- **`BottomSheet`** (`components/BottomSheet.tsx`): built on RN `Modal` with `transparent` so it works on web. Backdrop `overlay`. The sheet is `surface` with top radius 24, a 36×4 `surface3` grabber, a `title2` title and a close `IconButton` labelled `Close`. Max height 85 %, with scrolling content. Dismiss with a backdrop tap, a drag down past 80 px (native) or Escape (web). Use it for: category picker, month picker, Smart Import row editor, quick actions.

### 5.3 Money display

- **`AnimatedAmount`** (`components/AnimatedAmount.tsx`): renders `formatMoney` or `formatSignedMoney` and counts up from the previous value (0 on first mount) to the new value (section 6). Props: `value` (minor units), `currency`, `signed?`, `style`. When motion is off it renders the final string directly. It renders a `Text` (or a nested `Text` inside the caller's `Text`), so text matching keeps working. `accessibilityLabel` is always the final value, so screen readers never hear the in-between numbers.
- **`BalanceHeader`** (`components/BalanceHeader.tsx`): the hero block at the top of Home, Accounts, Budgets and the Insights screen.
  - Line 1, `overline` `muted`: context, for example `NOVEMBER 2026`.
  - Line 2, the hero: one `Text` with nested parts, for example `<Text><Text style={caption}>Spent </Text><AnimatedAmount style={display} …/></Text>`. Its text content is exactly `Spent €1,200.30`. The label sits on the baseline to the left of the big number. When the number would not fit, it shrinks to `displaySm` (`adjustsFontSizeToFit` on native, a measured width check on web).
  - Line 3, the delta chip: a pill with `arrow-up` or `arrow-down` and text like `€140 more than October` or `€80 less than October`. Spending more uses `warningSoft` / `warning`, spending less uses `incomeSoft` / `income`, and equal shows nothing. It is computed on the client from `summary.trend` (this month and the previous month's `spent`), so no API change is needed.
  - Line 4, stat pills: two `surface2` pills, each a single `Text` with the exact strings `Income €2,500.00` and `Net +€1,299.70`. `Income` text is `income`. `Net` is `text`.
- **`AmountText`**: one place for the amount colour and sign rules. `TransactionRow` uses it, and it keeps `testID="transaction-amount"` and `flexShrink: 0`.

### 5.4 Lists and rows

- **`MerchantAvatar`** (`components/MerchantAvatar.tsx`): a 40 round circle. Categorised: `categoryTint` background with the category icon in `categoryInk`. Uncategorised: `surface2` with the merchant initials (the first letters of the first two words, `callout` 600 `muted`). Transfer: `surface2` with `swap-horizontal` in `transfer`. Smart Import rows add an optional 14 px confidence dot at the bottom right.
- **`TransactionRow`** (restyled; testIDs unchanged): 64 high, padding 16 horizontal. Layout: avatar, then a column (`transaction-description` in `body`/500, one line with an ellipsis; the `transaction-label` row in `caption` `muted`, which keeps the `uncategorised-dot` when uncategorised), then the right column (`transaction-amount` in `callout`/600 tabular, `transaction-base-amount` `≈ …` in `caption` `muted`). Pressed: a `surface3` background plus scale 0.99. `accessibilityRole="button"` stays.
- **Group header** (Transactions): `overline`, `muted`, `formatDayHeader(date)` with `testID="group-header"`. The day's rows sit in one `ListGroup` with `testID="transaction-group"` on the wrapper.
- **`Badge`** (`components/Badge.tsx`): height 22, radius 8, `caption` 600, tones `neutral | income | warning | danger | ai | primary`, optional leading icon 12.

### 5.5 Categories (one-tap picking)

- **`CategoryTile`** (`components/CategoryTile.tsx`): a square tile (min 84 × 84, radius 16, `surface2`) holding a 40 icon circle (`categoryTint` and `categoryInk`) and the name below (`caption` 600, two lines max, centred). Selected: background `primarySoft`, a 2 px `primary` ring, and a 18 px check badge in the top-right corner (`primary` with an `onPrimary` check). Press: scale 0.95 spring plus a selection haptic on native.
- **`CategoryGrid`** (`components/CategoryGrid.tsx`): a `radiogroup` labelled `Category` with 4 columns on phones (`flexWrap`, gap 8) and 6 at widths of 600 or more. Each tile is `accessibilityRole="radio"`, `accessibilityLabel={category.name}` and `accessibilityState={{ checked, selected }}`. **A single tap selects. There is no Save step for the choice itself.** When there are more than 12 categories it shows 11 plus a `More` tile that opens the full grid in a `BottomSheet`. It replaces `Chips` for Category in `TransactionForm` and in the Budgets form.
- **`CategoryPill`** and **`CategoryFilterBar`**: a horizontal scroll of pills (height 40, a 20 icon circle plus the name) with `All` first. `radiogroup` labelled `Category`, items `radio`. Selected pill is `primary` / `onPrimary`. Used for the Transactions filter. The selected pill scrolls into view on mount (drill-down from Home).
- **`AccountPills`**: same pill style, `radiogroup` labelled `Account`, used in `TransactionForm`, Transactions filter, Import and Smart Import. Replaces `Chips` for accounts. Currency pills (Settings base currency, Add account) use the same pill.
- **`Chips`** stays exported (used by currency pickers). It is restyled to the pill look, keeping roles and labels.

### 5.6 Feedback states (`components/States.tsx`)

- **`SkeletonRows`**: rows shaped like the content (a 40 circle, two bars at 60 % and 35 % width, a right bar at 20 %) on `surface2`, inside a `ListGroup`. A shimmer band (40 % wide, `skeletonHighlight`, skewed −20°) sweeps across. `accessibilityLabel="Loading"` stays. New variants: `SkeletonBlock` (hero number, chart, card) and `SkeletonCard`.
- **`EmptyState`**: centred. A 64 icon circle (`primarySoft`, icon in `primary`), the message in `headline` (unchanged copy), an optional one-line hint in `body` `muted`, and the CTA `Button` (unchanged copy). Icons: Home `receipt-outline`, Transactions `search` or `receipt-outline`, Budgets `pie-chart-outline`, Accounts `wallet-outline`, Banks `business-outline`, Recurring `repeat`.
- **`InlineRetry`**: a `dangerSoft` card with an `alert-circle` icon. The text stays exactly `Couldn't load {what}.` with a `Retry` button.
- **`Toast`**: a pill on the inverse surface (`text` background, `background` text), 16 above the tab bar, optional leading icon (`checkmark-circle` for success). Slides up and fades in, and stays 3 s (unchanged). `accessibilityRole="alert"` and the live region stay.
- **`Banner`**: for the expired bank connection. `dangerSoft` card, `alert-circle`, the text `${institutionName} connection expired — Reconnect` unchanged, a chevron, and the whole card is tappable → `/settings/banks`.

### 5.7 Budget and chart components

- **`ProgressBar`** (`components/ProgressBar.tsx`): track `surface2`, height 10, radius pill. The fill has the static `width: "<p>%"` plus an animated `scaleX` from the left. Colour: `primary` when ok, `warning` at warning, `danger` when over. When over, the track shows a 2 px `danger` end-cap. `accessibilityRole="progressbar"` with `accessibilityValue` as today.
- **`CategoryChart`** (restyled; testIDs unchanged): a stacked bar, height 14, radius pill on the outer ends, 2 px gaps (as today). Each segment `category-segment` stays tappable. Below it, the legend becomes **category rows** in a `ListGroup`. Each `category-legend-item` row is 64 high: `MerchantAvatar` (category icon), `legend-name` (`body` 500), a thin 4 px share bar under the name in the category colour, and on the right the amount (`callout` tabular) above the share % (`caption` `muted`). A chevron makes clear the row drills in. The whole row is the tap target.
- **`TrendChart`** (restyled; `trend-month` unchanged): 6 month groups with 2 bars each (income `income`, spent `primary`). Bar width 10, top radius 4, height 140, no axis line, faint gridlines at 50 % and 100 % (`border`). The selected month is full opacity and the others are 45 %. Month labels are `caption`, with the selected one in `text` 600. A legend sits on top as two small `Badge`-like keys. Tapping a month group sets `?month=` (Home only).

---

## 6. Motion

### 6.1 Rules

- Library: Reanimated 4 (section 1.2). File `lib/motion.ts` exports durations, easings and `useMotionEnabled()`.
- `useMotionEnabled()` is `false` when the OS asks for reduced motion (Reanimated `useReducedMotion()`, which reads `prefers-reduced-motion` on web) **or** when `process.env.NODE_ENV === "test"`. When it is false, every component below renders its end state immediately: final numbers, full bars, no entering animations, and a static skeleton (no shimmer). Opacity-only fades of 120 ms or less may remain under reduced motion. Nothing moves or scales.
- Entering and layout animations pass `.reduceMotion(ReduceMotion.System)`.
- Animate only `transform` and `opacity` except where noted (trend bar height, tab indicator width).
- Easing: `out` = `Easing.bezier(0.2, 0, 0, 1)` (decelerate), `in` = `Easing.bezier(0.3, 0, 1, 1)`, `inOut` = `Easing.bezier(0.4, 0, 0.2, 1)`. Spring `press` = `{ damping: 20, stiffness: 300 }`. Spring `sheet` = `{ damping: 26, stiffness: 260 }`.
- Stagger lists only on first load, for the first 10 items, 30 ms apart. Items added by `Load more` or refetches don't stagger.

### 6.2 Motion list

| # | What | Component | Animation | Duration / easing |
|---|---|---|---|---|
| M1 | Press feedback on buttons, rows, cards, pills | `components/motion/PressableScale.tsx` | scale to 0.97 (buttons), 0.99 (rows), 0.95 (tiles, pills, FAB) on press-in, back on release | spring `press` |
| M2 | Screen content entrance | `components/motion/FadeIn.tsx` | opacity 0→1, translateY 8→0 | 220 ms `out` |
| M3 | List item entrance (transaction rows, category rows, budget rows, accounts, import review rows) | `FadeIn` with `index` | as M2, delay `min(index, 9) × 30 ms` | 220 ms `out` |
| M4 | Hero and balance count-up | `AnimatedAmount` | number tweens from the previous value (0 on first mount) to the new one, JS `requestAnimationFrame` tween, formatted each frame | 600 ms, ease-out cubic. Month change 400 ms |
| M5 | Delta chip | `BalanceHeader` | fade and scale 0.9→1 after the count-up | 180 ms `out`, delay 450 ms |
| M6 | Budget progress | `ProgressBar` | fill `scaleX` 0→1 (origin left), delay `index × 40 ms`. Colour change crossfades | 500 ms `out`, colour 200 ms |
| M7 | Category stacked bar reveal | `CategoryChart` | the whole bar wrapper `scaleX` 0→1 from the left, then the legend rows by M3 | 450 ms `out` |
| M8 | Trend bars | `TrendChart` | each bar height 0→value from the bottom, 30 ms stagger per month. On data change, heights tween from old to new | 400 ms `out`, change 300 ms `inOut` |
| M9 | Month switch | `MonthSwitcher` | label translateX ±12 and fade. Content below crossfades (opacity 1→0.4→1 while refetching) | 180 ms `out` |
| M10 | Skeleton shimmer | `SkeletonRows`, `SkeletonBlock` | band translateX −100 %→+100 %, repeating | 1200 ms linear, loop |
| M11 | Bottom sheet | `BottomSheet` | backdrop opacity 0→1. Sheet translateY 100 %→0. Close: translateY → 100 % | backdrop 200 ms, open spring `sheet`, close 180 ms `in` |
| M12 | Toast | `Toast` | translateY 12→0 and fade in, fade out | in 180 ms `out`, out 150 ms `in` |
| M13 | Tab indicator | tab bar | `primarySoft` pill width 24→56 and opacity 0→1 | 200 ms `out` |
| M14 | Category tile select | `CategoryTile` | M1 scale, background crossfade, check badge `ZoomIn` | 150 ms |
| M15 | Segmented control thumb | `SegmentedControl` | thumb translateX to the selected segment | spring `press` |
| M16 | FAB hide and show on scroll | `Fab` | translateY 0↔80 | 200 ms `inOut` |
| M17 | Row remove or exclude (Smart Import, delete) | `Animated.View layout={LinearTransition}` with `exiting={FadeOut}` | layout shift plus fade | 200 ms |
| M18 | AI "thinking" (analysing file, refreshing insights) | `components/motion/Thinking.tsx` | sparkles icon scale 1→1.08 and opacity 0.7→1, repeating with reverse. Step check icons `ZoomIn` | 900 ms `inOut` loop, check 200 ms |
| M19 | Ask answer typing dots | `Thinking` variant `dots` | 3 dots opacity 0.3→1, 150 ms stagger | 900 ms loop |
| M20 | Success check (import result, budget saved) | `components/motion/SuccessCheck.tsx` | circle `ZoomIn` spring, then the check draws as a stroke (scaleX of a clipped View), then M4 on the count | spring `press`, 250 ms |
| M21 | Insights card arrival | `InsightsCard` | M2. When text refreshes, crossfade old→new | 250 ms |

Haptics (native only, `expo-haptics`): `selectionAsync()` on category, account and month pick and on segmented change. `notificationAsync(Success)` on import confirm and transaction save. Never on scroll or on web.

---

## 7. Screen specs: tabs

Each spec lists **purpose**, **layout from top to bottom**, **interactions**, **states**, and **copy and testIDs to keep**. File paths are existing files unless marked new.

### 7.1 Home: `app/(tabs)/index.tsx`

Purpose: "How am I doing this month, and where did it go?"

Layout:
1. **Top bar**: greeting `caption` `muted` on the left ("Good evening"), and a 44 `IconButton` with `sparkles` labelled `Insights` → `/insights?month=` on the right. The sparkles button appears only while AI is available.
2. `MonthSwitcher`.
3. `Banner` for an expired bank, unchanged copy and behaviour.
4. `BalanceHeader` (section 5.3): `Spent €1,200.30` hero, delta chip vs the previous month, pills `Income €2,500.00` and `Net +€1,299.70`.
5. **Quick actions**: three 64 round `surface2` buttons with an icon and a `caption` label below:
   - `New` (icon `add`), `accessibilityLabel="New transaction"` → `/transaction/new?month=`. It must not be named `Add transaction` (section 1.1).
   - `Upload` (icon `cloud-upload-outline`), `accessibilityLabel="Upload a statement or receipt"` → `/smart-import`. Shown only when AI is available. Otherwise it goes to `/import` with the label `Import CSV`.
   - `Insights` (icon `sparkles` in `ai`), `accessibilityLabel="See insights"` → `/insights?month=`. Shown only when AI is available.
6. **`InsightsCard`** (section 9.1), only when AI is available.
7. `SectionLabel` `WHERE IT WENT`, then a `Card` with `CategoryChart`: the stacked bar and category rows. **Tapping a category row or segment drills in**: `router.push({ pathname: "/transactions", params: item.categoryId ? { month, category: item.categoryId } : { month } })`, the same call as today.
8. `SectionLabel` `LAST 6 MONTHS`, then a `Card` with `TrendChart`.

States:
- Loading: `SkeletonBlock` for the hero, then three quick-action circles, then a `SkeletonCard`.
- Error: `InlineRetry what="the summary"`.
- `!hasTransactions`: `EmptyState` with `No transactions yet`, the hint `Add one by hand or upload a bank statement.`, and the button `Add transaction`. The quick actions are **hidden** in this state, so only one `Add transaction` button exists, plus a secondary `Upload a statement` button when AI is available.
- Month with zero income and spending: `EmptyState` with `No transactions in {Month YYYY}` and `Add transaction`. No charts, no quick actions.

Kept: `Previous month`, `Next month`, the header `formatMonth`, `Spent …`, `Income …`, `Net …` single text nodes, `category-segment`, `category-legend-item`, `legend-name`, `trend-month`, the banner copy and its push to `/settings/banks`.

### 7.2 Transactions: `app/(tabs)/transactions.tsx`

Purpose: "Find and fix a transaction."

Layout:
1. Header row: `MonthSwitcher` on the left. On the right, a `Refresh` `IconButton` (only with active banks, label `Refresh`, as today). The header "+" button is removed and replaced by the FAB.
2. **Search**: a filled `TextField` with a `search` icon, label `Search` (visually hidden on screen but kept as `accessibilityLabel`), placeholder `Search descriptions`, and a clear `x` button inside. Debounce stays at 300 ms.
3. `CategoryFilterBar` (`All` plus categories with icons). It scrolls the selected pill into view, so drilling from Home lands with the category visibly selected.
4. `AccountPills` (`All` plus accounts), only with more than one account.
5. An active-filter summary line when filtered, for example `Groceries · 6 transactions · €182.40`, with a `Clear` link.
6. Day groups: `group-header` overline, then a `ListGroup` of `TransactionRow`s with M3 entrance.
7. `Load more` as a `secondary` button (unchanged copy).
8. **`Fab`**: `Add transaction` → `/transaction/new?month=`.

States: `SkeletonRows`, `InlineRetry what="transactions"`, and the empty states exactly as today: `No transactions match "{q}"` / `Clear search`, `No transactions match these filters` / `Clear filters`, `No transactions in {Month}` / `Add transaction`. Pull-to-refresh on native, and the toast `N new transactions` as today.

### 7.3 Budgets: `app/(tabs)/budgets.tsx`

Purpose: "Am I on track for each category?"

Layout:
1. `MonthSwitcher`.
2. `BalanceHeader` variant `budget`: `overline` `TOTAL BUDGET`, hero `€820.40 left` (sum of remaining, count-up). When the total is over: `€16.00 over` in `danger`. Below it, one `ProgressBar` for the total.
3. `ListGroup` of `BudgetRow`s (restyled): a `MerchantAvatar`-style category icon and the name (`body` 500), with the right text on the right, unchanged: `€60.00 left` (`muted`), `€16.00 over` (`danger`), or `left` in `warning` at warning. A `ProgressBar` with `budget-bar-fill` sits beneath, and the detail `€74.30 of €100.00` (`caption`). The whole row is tappable → edit sheet for that category (prefilled).
4. `Set a budget` as a `secondary` button with a `add` icon.

**Set a budget sheet** (`BottomSheet`, title `Set a budget`): step 1 is a `CategoryGrid` without Income. One tap selects it and shows step 2: an amount `TextField` labelled `Monthly budget` (amount variant), then `Save budget`. Errors are unchanged (`Pick a category`, `Budget must be greater than 0`). On success: the toast `Budget saved`, the sheet closes, and the row bar animates M6.

States: skeleton, `InlineRetry what="budgets"`, and the empty state `No budgets yet` / `Set a budget` (which opens the sheet).

### 7.4 Accounts: `app/(tabs)/accounts.tsx`

Purpose: "How much do I have, and where?"

Layout:
1. `Heading` `Accounts`.
2. `BalanceHeader` variant `total`: `overline` `TOTAL`, hero the sum of balances (count-up). Shown only when every account has the same currency, because `/accounts` has no converted balances and the UI must not do FX itself. Otherwise it is hidden.
3. `ListGroup` of `account-row`s, 72 high: an avatar (`wallet` icon for manual accounts, `business` for bank-linked accounts, coloured with `primarySoft`), then `account-name` (`body` 500) over a subtitle (`caption` `muted`: currency plus `Bank` or `Manual`), and on the right the balance (`callout` 600 tabular, `AnimatedAmount`). A tap → `/transactions?account=<id>` (a new drill-down).
4. `Add account` as a `primary` button.

States: skeleton, `InlineRetry what="accounts"`, and the empty state `No accounts yet` / `Add account`.

### 7.5 Settings: `app/(tabs)/settings.tsx`

Purpose: "Change how the app works."

Layout: `Heading` `Settings`, then a profile card (a 48 initials avatar plus `Signed in as {email}` in `body` `muted`), then grouped `ListGroup`s of **setting rows** (56 high, a 32 icon tile, a label, an optional value on the right and a chevron). Each row is `accessibilityRole="button"` with `accessibilityLabel` equal to its visible label:

- **Money**: `Base currency` (value e.g. `EUR`, opens a sheet with currency pills, toast `Base currency updated`), `Categories` → `/categories`, `Recurring payments` → `/recurring`.
- **Import and banks**: `Smart import` (only when AI is available, `ai` sparkles icon) → `/smart-import`, `Import Revolut CSV` → `/import`, `Banks` → `/settings/banks`.
- **Your data**: `Export CSV` (web only, as today).
- **Account**: `Log out` (in `text`), then `Delete account` (in `danger`, with the `trash` icon) → `/delete-account`.

The visible labels `Banks`, `Import Revolut CSV`, `Categories`, `Recurring payments`, `Export CSV`, `Log out`, `Delete account` are unchanged (Maestro taps `Banks`).

---

## 8. Screen specs: stack and modal screens

All modals use the native modal presentation from `app/_layout.tsx`. Inside, a **sheet header** is used: a grabber (native), a `title2` title on the left and a close `IconButton` labelled `Close` on the right. Forms put the primary button in `Screen footer`, sticky above the keyboard.

### 8.1 Add transaction: `app/transaction/new.tsx` and `components/TransactionForm.tsx`

Purpose: "Log one spend in a few taps."

Order of fields (top to bottom). The form is reordered and restyled, and its logic is unchanged:
1. **Type toggle**: a visible RN `Switch` labelled `Expense` in a `surface2` pill row, with the text `Expense` or `Income` next to it (as today). A segmented control would look nicer, but the real `Switch` keeps `getByRole("switch", { name: "Expense" })` and `fireEvent(…, "valueChange", false)` working with no test changes. Track colours: `primary` when on (Expense), `income` when off (Income). The amount prefix changes to `−` or `+` to match.
2. **Amount**: the `TextField` amount variant (big centred `displaySm`, currency symbol of the chosen account as a prefix, `decimal-pad`), label `Amount`, autofocus when new.
3. **Category**: `CategoryGrid` (one tap). Shown before the description because it is the decision people make most.
4. **Description**: `TextField` labelled `Description`.
5. **Account**: `AccountPills` (hidden when only one account, and when bank-locked, as today).
6. **Date**: three quick pills `Today` / `Yesterday` / `Pick…` plus the `TextField` labelled `Date` (`YYYY-MM-DD`) which `Pick…` reveals. The default comes from `defaultDate` as today. Keep the `Date` field mounted, collapsed, so its label stays queryable.
7. **Note**: `TextField` labelled `Note`, collapsed behind `Add a note` until tapped, but rendered when `initial.note` exists.
8. The merchant-rule `checkbox` row as today (same label), styled as a `surface2` card with a check icon.
9. Footer: `Save` (`primary`). Errors (`Pick an account`, `Enter an amount`, `Enter a valid date`, `Enter a description`) show above the footer with a 4 px shake (translateX ±4, 3 cycles, 240 ms, skipped with reduced motion).

Title: `Add transaction`. On success: the toast `Transaction added`, a success haptic, back.

### 8.2 Transaction detail and edit: `app/transaction/[id].tsx`

Purpose: "See one transaction and fix it."

Layout:
1. A **detail hero** on top: a 56 `MerchantAvatar`, the description (`headline`), then the amount (`displaySm`, amount colours) and a line `caption` `muted`: `{formatDayHeader(date)} · {accountName}`. `TransferNote` (unchanged text) shows as a `Badge`-style line with `swap-horizontal` when it is a transfer.
2. The bank note `From your bank: only the category and note can change.` as an `info` card (unchanged copy).
3. `TransactionForm` with `bankLocked`, `offerMerchantRule` as today. For bank transactions, locked fields are not shown as disabled inputs. They are already shown read-only in the hero, so the form shows only `CategoryGrid` and `Note`. The `Amount` and `Description` fields stay mounted read-only for manual transactions only.
4. `Delete` (`danger` variant, manual only) at the bottom. It opens a confirm `BottomSheet` titled `Delete this transaction?` with `Delete` (solid danger) and `Cancel`.

Title: `Edit transaction`. Toasts unchanged: `Transaction saved`, `Transaction deleted`.

### 8.3 Add account: `app/add-account.tsx`

Title `Add account`. Fields: `Name` (placeholder `Revolut EUR`), currency pills (`Currency` radiogroup), `Opening balance` (amount variant). Footer: `Save`, with `Cancel` as `ghost`. Errors and toast `Account added` are unchanged.

### 8.4 Categories: `app/categories.tsx`

Purpose: "See and add categories."

A grid of `CategoryTile`s (4 columns) instead of a list. Each tile keeps `testID="category-row"` and is display-only (it is not a radio here). Above it, an inline add row: `TextField` labelled `New category` with an `Add category` button. New categories get the default `tag`→`pricetag` icon and grey colour (as the API does). The new tile appears with M3 plus M14 `ZoomIn`. Errors are unchanged (`Name is required`). Toast `Category added`.

### 8.5 Recurring: `app/recurring.tsx`

Title `Recurring payments`. A `BalanceHeader` variant: hero `€24.98 per month`, one `Text` with that exact content. Then a `ListGroup` of `recurring-row`s: avatar (initials) and one `Text` with the exact current string `Spotify €10.99 · next 7 Dec` (the visual split into name, amount and date is done with nested `Text` styles inside that one `Text`), and `Ignore` as a `ghost` small button on the right. Ignored rows leave with M17. Empty state `No recurring payments found yet`.

### 8.6 Banks: `app/settings/banks.tsx`

A `ListGroup` of `bank-row`s: a `business` avatar, the institution name, and `bank-badge` rendered as a `Badge` (tone `income` active, `neutral` pending, `danger` expired or failed) with the unchanged `badgeText()` copy. Actions (`Reconnect`, `Try again`, `Disconnect`) are `ghost` buttons. Error copy is unchanged and shown in `dangerSoft` cards. Empty state `No banks connected` / `Connect a bank`. Footer button `Connect Revolut` (`secondary`).

### 8.7 Delete account: `app/delete-account.tsx`

A `dangerSoft` card with `warning` icon and `DELETE_WARNING` (unchanged). `Password` field. Footer `Delete my account` (solid danger), and `Cancel` (`ghost`). Errors unchanged.

### 8.8 Auth: `app/(auth)/login.tsx`, `signup.tsx`, `forgot-password.tsx`, `app/reset-password.tsx`

Purpose: get in fast. Shared layout `AuthScreen` (`components/AuthScreen.tsx`, new): content vertically centred, max width 420. On top, a 64 rounded-square app mark (an abstract shape in `primary`; no third-party logo) with M2. Then the `title1` heading, the fields, and the primary button full width. The secondary link goes at the bottom.

Copy unchanged: `Log in to Money Tracker`, `Email`, `Password`, `Forgot password?`, `Log in`, `New here? Sign up`, `Create your account`, `At least 10 characters.`, `Sign up`, `Already have an account? Log in`, `Check your email`, `We sent a link to {email}`, `Open it on this device to confirm your email and log in.`, `Resend email`, `Email sent again.`, `Back to Log in`, `Reset your password`, `RESET_SENT`, `Send reset link`, `Choose a new password`, `New password`, `Confirm password`, `Passwords don't match`, `Change password`, `Password changed`, `You can now log in with your new password.`, `Go to Log in`, and every `authErrorMessage` string.

"Check your email" and "Password changed" use `SuccessCheck` (M20) above the heading. The password fields get a show or hide `eye` `IconButton` labelled `Show password` inside the input. It is not part of the input's own label, so `getByLabelText("Password")` stays unique.

### 8.9 Import Revolut CSV: `app/import.tsx` (fast path, restyled only)

Title `Import Revolut CSV`, hint `Revolut app → Account → Statement → Excel/CSV` (unchanged), `AccountPills` (`Account` radiogroup), the error, the primary `Choose CSV file`. The result `import-result` becomes a `Card` with `SuccessCheck` and the exact unchanged text `{n} imported · {d} duplicates · {s} skipped (pending or reverted)`. A `ghost` link below says `Try Smart import for other banks, PDFs or photos` → `/smart-import` (AI available only).

---

## 9. New screens

New routes are registered in `app/_layout.tsx` inside the signed-in `Stack.Protected` group:

```tsx
<Stack.Screen name="insights" options={{ headerShown: false }} />
<Stack.Screen name="smart-import" options={{ presentation: "modal" }} />
```

AI availability: `lib/queries.ts` gets `useAiStatus()`, which calls `GET /ai/status` and returns `{ available: boolean }`, with `staleTime` 5 min. When it is pending, errors or returns `available: false`, every AI entry point is **hidden**, not disabled: the Home insights card, the sparkles button, the Upload and Insights quick actions, and the Smart import row. Opening `/insights` or `/smart-import` directly then shows a calm empty state: `Insights aren't available right now.` / `Smart import isn't available right now. You can still import a Revolut CSV.` with a `Import Revolut CSV` button.

> API shapes below are what the UI needs. The API spec owns the final routes. If they differ, adapt `lib/types.ts`, not the screens.

### 9.1 Home insights card: `components/insights/InsightsCard.tsx` (new)

Data: `GET /insights?month=YYYY-MM` returns a cached result (section 9.2 type). The card uses `summary` and the first tip.

Layout: a `Card` with an `aiSoft` background tint (a 4 % `ai` wash on `surface`), `testID="insights-card"`.
- Row: a `sparkles` icon (`ai`) and an `overline` `INSIGHTS`, then `Badge` tone `ai` `AI` on the right.
- `summary` in `headline` (max 3 lines), for example "You spent €1,200 in November, €140 more than October, mostly on Eating out."
- One tip as a line with a `bulb-outline` icon in `body` `muted` (1 line max, ellipsis).
- Footer link `See all insights` with a chevron. The whole card is tappable → `/insights?month=`.

States: loading → `SkeletonCard` (3 lines). `status: "generating"` → the `Thinking` icon (M18) plus `Looking at your month…`. Error, or no AI → the card is not rendered at all. Fewer than 5 expense transactions in the month → the card shows `Add a few more transactions and I'll tell you where your money goes.` without a link.

### 9.2 Insights screen: `app/insights.tsx` (new)

Purpose: "Explain my spending in plain words."

Type (`lib/types.ts`):

```ts
interface Insights {
  month: string; currency: string;
  status: "ready" | "generating" | "not_enough_data";
  generatedAt: string | null;
  summary: string;
  whereMoneyWent: { categoryId: string | null; name: string; color: string | null; amount: number; share: number; note?: string }[];
  changes: { name: string; categoryId: string | null; amount: number; previous: number; text: string }[];
  unusual: { description: string; date: string; amount: number; text: string }[];
  subscriptions: { name: string; amount: number; text: string }[];
  budgetRisks: { categoryId: string; name: string; percent: number; text: string }[];
  tips: string[]; // 3–5
}
```

Calls: `GET /insights?month=`, `POST /insights/refresh { month }`, `POST /insights/ask { month, question }` → `{ answer: string }`.

Layout (one scroll, `testID` on each section):
1. Sheet-style header: back `IconButton` labelled `Back`, title `Insights`, and a `refresh` `IconButton` labelled `Refresh insights` on the right (spins 360° once in 600 ms while refreshing; static under reduced motion).
2. `MonthSwitcher` (shares `?month=` with Home).
3. **Summary** (`insights-summary`): a `Card` with an `aiSoft` tint, the `summary` in 18/26 weight 600, and below it `caption` `muted` `Updated {relative time}` plus an `AI` badge.
4. **Where your money went** (`insights-where`): `SectionLabel` `WHERE YOUR MONEY WENT`. A `ListGroup` of category rows (same style as Home's legend rows: icon, name, share bar, amount, %) with an optional `note` line in `caption`. Tap → `/transactions?month&category` (the same drill-down as Home).
5. **Biggest changes** (`insights-changes`): `SectionLabel` `BIGGEST CHANGES VS LAST MONTH`. Rows: an icon, the name, and `text`. On the right a delta `Badge` (`↑ €140` in `warning` tone or `↓ €80` in `income` tone).
6. **Unusual spends** (`insights-unusual`): `SectionLabel` `ONE-OFFS AND SURPRISES`. Rows: an initials avatar, the description, `text`, the date, and the amount on the right. Tap → Transactions searched with `?q=<description>&month=`.
7. **Subscriptions to review** (`insights-subscriptions`): `SectionLabel` `SUBSCRIPTIONS WORTH A LOOK`. Rows with `repeat` icon, name, `text`, amount per month. Footer link `See all recurring payments` → `/recurring`.
8. **Budget risk** (`insights-budget-risk`): only when non-empty. Rows with a small `ProgressBar` at `percent`, coloured by risk, and `text`. Tap → `/budgets?month=`.
9. **Tips** (`insights-tips`): `SectionLabel` `TIPS`. A numbered list of 3–5 cards, each with a `bulb-outline` icon in `ai` and the tip in `body`. M3 stagger.
10. **Ask about my spending** (`insights-ask`): a `Card`:
    - Title `Ask about my spending` (`headline`).
    - Suggestion pills (one tap fills in and sends): `Where can I save?`, `Why is this month different?`, `How much on eating out?`.
    - A multiline `TextField` labelled `Your question` (placeholder `e.g. How much did I spend on travel this year?`, max 300 chars) plus a 44 round `primary` send `IconButton` labelled `Ask`.
    - Answers as chat bubbles below: the question right-aligned in `primarySoft`, the answer left-aligned in `surface2` with a sparkles avatar. While waiting, show the `Thinking` dots (M19). Errors show inline: `Couldn't get an answer. Try again.`
    - Fine print in `caption` `muted`: `AI answers can be wrong. Only totals by category and merchant are shared, never account numbers.`

States: loading → `SkeletonBlock` plus three `SkeletonCard`s. `generating` → a full-width `Thinking` (M18) with `Looking at your month…` and the sections hidden. `not_enough_data` → `EmptyState` `Not enough transactions in {Month} yet.` / `Add transaction`. Error → `InlineRetry what="insights"`. Empty sections are omitted, not shown as empty.

### 9.3 Smart Import: `app/smart-import.tsx` (new, modal)

Purpose: "Turn any statement or receipt into transactions, and let me check them first."

One route with a local `step` state: `pick → analysing → review → saving → done`. Back from `review` asks `Discard this import?` in a sheet. Components live in `components/import/` (new).

Types the UI needs (`lib/types.ts`):

```ts
interface SmartImportRow {
  id: string; include: boolean;
  date: string; amount: number; currency: string; description: string;
  categoryId: string | null;
  confidence: "high" | "medium" | "low";
  flags: ("duplicate" | "transfer" | "pending" | "fx")[];
  reason?: string; // plain words: "Date was unclear on the photo"
}
interface SmartImportPreview {
  id: string; status: "analysing" | "ready" | "failed";
  fileName: string; kind: "csv" | "pdf" | "image";
  detected: { accountId: string | null; currency: string | null; bankName: string | null };
  rows: SmartImportRow[]; error?: string;
}
```

Calls: `POST /imports/smart` (multipart `file`, optional `accountId`) → `SmartImportPreview`. `GET /imports/smart/:id` polls every 2 s while `analysing`. `POST /imports/smart/:id/commit { accountId, rows }` → `{ imported, duplicates, skipped }`.

**Step 1, Pick** (`testID="smart-import-pick"`)
- Title `Smart import`. Subtitle `body` `muted`: `Upload a bank statement or a receipt. We'll find the transactions and you check them before anything is saved.`
- A **drop zone** card, 180 high, dashed 2 px `border`, radius 24, a `cloud-upload-outline` 40 icon in `primary`, and the text `Choose a file`, with `caption` `CSV, PDF or a photo · up to 10 MB` below. It is a `button` labelled `Choose a file`. On web it also accepts drag-and-drop (the border turns `primary` and the background `primarySoft` while dragging).
- Native only, two `secondary` buttons in a row: `Take a photo` (`camera-outline`) and `From photos` (`images-outline`), via `expo-image-picker`.
- `AccountPills` labelled `Account` with the hint `Optional. We'll try to detect it.`
- Bottom `ghost` link: `Revolut CSV? Use the quick import` → `/import`.
- Client errors: `This file is too big. The limit is 10 MB.`, `This file type isn't supported. Use CSV, PDF, JPG or PNG.`

**Step 2, Analysing** (`testID="smart-import-analysing"`)
- Centred `Thinking` (M18) at 64 px with a file chip below (icon by kind plus `fileName`).
- A checklist of 3 steps, each ticking off with M18 checks while time passes (the steps are cosmetic, timed at 1.5 s and 4 s; the last waits for the server): `Reading your file`, `Finding transactions`, `Sorting into categories`.
- `caption` `muted`: `This can take up to a minute for long statements.`
- `Cancel` as a `ghost` button, which goes back to Pick.
- Failure → a `dangerSoft` card: `We couldn't read this file.` plus `error` if present, and the buttons `Try another file` and, for CSV files, `Use Revolut CSV import`.

**Step 3, Review** (`testID="smart-import-review"`). This is the heart of the flow.
- Header summary: `title2` `{n} transactions found`. A line with badges: `{k} to check` (warning), `{d} already added` (neutral), `{t} transfers` (neutral).
- **Account row**: `Account` with the detected account as a pill and a `Detected` `Badge` (ai), or `AccountPills` if nothing was detected. It is required before confirming. If the detected currency differs from the account currency, an info line says so.
- `SegmentedControl`: `All` | `To check ({k})` | `Duplicates ({d})`. Default `To check` when k > 0, else `All`.
- **Rows** (`ListGroup`, each `testID="smart-import-row"`), 72 high:
  - On the left, an include checkbox (24 round, `primary` when checked), `accessibilityRole="checkbox"` labelled `Include {description}`.
  - A `MerchantAvatar` with a confidence dot.
  - The middle: the description (`body` 500, one line) over a line with the date and a **category chip** (icon plus name in `categoryTint`, or `Pick category` in `warning` when null). **Tapping the chip opens the category sheet (`CategoryGrid`). One tap picks and closes.**
  - On the right: the amount (amount colour rules) above the **confidence badge** (`testID="confidence-badge"`): high → no badge (a quiet green dot only on the avatar), medium → `Check` (warning), low → `Unsure` (danger). Flags show as extra badges: `Duplicate` (neutral, row unchecked by default, row 50 % opacity), `Transfer` (neutral, `swap-horizontal`), `Pending` (neutral, unchecked by default).
  - Tapping the row body opens the **row editor sheet** (`components/import/RowEditorSheet.tsx`): `reason` at the top in a `warningSoft` card when present, then `Amount` (amount variant with the Expense switch), `Description`, `Date` with quick pills, `CategoryGrid`, and `Done`. Edits are local until confirm. An edited row gets confidence `high` and an `Edited` badge.
  - Swipe left on native, or the trailing `…` menu on web, gives `Leave out`, which is the same as unchecking (M17).
- Bulk action above the list, shown only when it applies: `Set category for all {merchant} ({count})` appears after picking a category for a row whose description repeats.
- **Sticky footer**: `primary` `Add {m} transactions` (m = included rows; disabled with `Pick an account first` when no account), and `caption` `muted` with the total below: `Total −€482.10`.

**Step 4, Saving**: the footer button shows its loading state. Rows stay visible.

**Step 5, Done** (`testID="smart-import-result"`)
- `SuccessCheck` (M20), `displaySm` count-up `{imported}`, and `headline` `transactions added`.
- One line in `body` `muted`: `{imported} added · {duplicates} duplicates skipped · {left} left out`.
- Buttons: `See transactions` (`primary`, → `/transactions?month=<month of most rows>`), `Import another file` (`secondary`), `Done` (`ghost`, back).
- Invalidate `TRANSACTION_DEPENDENT_KEYS` plus `["insights"]`. Toast: none, because the screen itself confirms.

Mock-friendly: every step renders from the preview object, so tests drive it with `mockFetch` fixtures (`status: "analysing"` then `"ready"`). The UI never calls a model.

---

## 10. Copy guide

- Second person, present tense, under 12 words a line. "You spent", "Pick a category", "We couldn't read this file."
- Numbers through `formatMoney` / `formatSignedMoney` from `@money/core`. Never hand-format.
- Buttons say what happens: `Add 21 transactions`, not `Confirm`.
- AI text is labelled `AI` with the sparkles icon and is never shown as a fact without the fine print on the Insights screen.
- No jargon: "already added" not "duplicate detected", except the `Duplicate` badge, which users know.

## 11. Accessibility

- Contrast: all text pairs in section 2 meet 4.5:1 (body) or 3:1 (≥ 18 px bold). Category colours are used only for icons and bars, never for text.
- Every icon-only control has an `accessibilityLabel`. Avatars are `accessible={false}`, since the row label carries the meaning.
- Hit targets of at least 48 dp. `hitSlop` where the visual is smaller.
- Reduced motion handled globally (section 6.1). Haptics are never the only feedback.
- Web: visible focus ring (2 px `primary`, offset 2) on every pressable via `:focus-visible` style on web. The bottom sheet traps focus and returns focus on close. Escape closes it.
- Dynamic Type: layouts wrap instead of truncating amounts. The amount column has `flexShrink: 0` and descriptions truncate first.

## 12. Implementation order and test impact

1. `lib/theme.ts` (tokens, keeping locked light values), `lib/tokens.ts`, `lib/motion.ts`, `lib/category-style.ts`. Install Reanimated, worklets, haptics and image-picker with `npx expo install`, and update `jest.setup.ts`.
2. Primitives and motion components (`ui.tsx`, `components/motion/*`, `States.tsx`, `Toast.tsx`, `BottomSheet`, `SegmentedControl`, `MonthSwitcher`, `Badge`, `ProgressBar`, `AnimatedAmount`, `BalanceHeader`, `MerchantAvatar`, `CategoryTile`, `CategoryGrid`, `CategoryFilterBar`, `AccountPills`, `Fab`). Unit tests: `AnimatedAmount` renders the final value under test. `CategoryGrid` exposes radios by name and one press calls `onChange`. `ProgressBar` keeps the `%` width.
3. Restyle existing components (`TransactionRow`, `BudgetRow`, `CategoryChart`, `TrendChart`, `TransactionForm`). Run existing tests after each one.
4. Restyle screens: tabs, then modals, then auth.
5. New: `InsightsCard`, `app/insights.tsx`, `app/smart-import.tsx` with `components/import/*`, and `useAiStatus`. Tests: AI unavailable hides every entry point. The review shows confidence badges, a category chip tap picks in one tap, excluding a row changes the `Add {m} transactions` count, and commit posts only the included rows. Insights renders every section from a fixture and the Ask box shows a mocked answer.
6. Browser pass (dev-browser at http://localhost:8081, dark and light): the PRD happy path still reads `Spent €1,200.30`, tapping Groceries shows 6 rows, Budgets shows `€20.50 over`, and the CSV import path shows `6 imported · 0 duplicates · 2 skipped`. Then Smart Import with the mock provider, and Insights with the mock provider. Screenshots in dark and light.

Expected test edits: none for existing assertions if section 1.1 is followed. The only allowed change is moving queries from `getBy` to `getAllBy` where a redesign adds a second element with the same accessible name, and section 1.1 already avoids that.
