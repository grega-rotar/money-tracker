// UI-016: with motion off (OS, pref or Jest), every playful screen renders its final state
// at once: no looping, spring or decay animation, no confetti, and the locked texts at
// first render. Sheets and toasts fade only (PRD §8.5 reduced-motion column, FR-14).
import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useEffect, type ReactElement } from "react";
import { StyleSheet, Text } from "react-native";
import * as Reanimated from "react-native-reanimated";
import HomeScreen from "../app/(tabs)/index";
import BudgetsScreen from "../app/(tabs)/budgets";
import TransactionsScreen from "../app/(tabs)/transactions";
import LoginScreen from "../app/(auth)/login";
import ImportScreen from "../app/import";
import InsightsScreen from "../app/insights";
import NewTransactionScreen from "../app/transaction/new";
import { BottomSheet } from "../components/BottomSheet";
import { CelebrationHost } from "../components/CelebrationSheet";
import { ToastProvider, useToast } from "../components/Toast";
import { resetCelebrations } from "../lib/celebrate";
import { MotionOverride } from "../lib/motion";
import { ANA_CATEGORIES, anaNovember } from "./ana-november";
import { mockFetch } from "./mock-fetch";
import { renderWithClient } from "./render";

jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const { MockSwipeable } = jest.requireActual("./swipeable-mock");
  return { __esModule: true, default: MockSwipeable };
});

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const hidden = { includeHiddenElements: true } as const;
const AI_ON = { status: 200, body: { enabled: true, consented: true, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } } };

// Ana, November 2026 (§12 seed), as Home and Insights read it.
const SUMMARY = {
  month: "2026-11",
  currency: "EUR",
  income: 250000,
  spent: 120030,
  net: 129970,
  hasTransactions: true,
  byCategory: [
    { categoryId: "c-housing", name: "Housing", color: "#6a4ce2", amount: 65000 },
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", amount: 24000 },
    { categoryId: "c-eating-out", name: "Eating out", color: "#f47230", amount: 7600 },
  ],
  trend: [
    { month: "2026-10", income: 0, spent: 2498 },
    { month: "2026-11", income: 250000, spent: 120030 },
  ],
};
const BUDGETS = {
  currency: "EUR",
  items: [
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", fromMonth: "2026-11", budget: 30000, spent: 24000, remaining: 6000, percent: 80, status: "warning" },
    { categoryId: "c-eating-out", name: "Eating out", color: "#f47230", fromMonth: "2026-11", budget: 6000, spent: 7600, remaining: -1600, percent: 127, status: "over" },
  ],
};
const STREAK = { current: 4, todayLogged: true, today: "2026-11-20", days: STREAK_DAYS };
const INSIGHTS = {
  headline: "Eating out is up this month",
  summary: "You spent €1,200 in November, €140 more than October, mostly on Eating out.",
  changes: [{ category: "Eating out", direction: "up", text: "€76 vs €20 in October." }],
  unusual: [],
  subscriptions: [],
  budgetRisks: [{ category: "Groceries", level: "watch", text: "80% used with a week to go." }],
  tips: [{ title: "Cook twice a week", text: "Could save about €40.", category: "Eating out" }],
};

const ANIMATIONS = ["withRepeat", "withSpring", "withDecay"] as const;
let spies: jest.SpyInstance[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  resetCelebrations();
  mockParams = {};
  spies = ANIMATIONS.map((name) => jest.spyOn(Reanimated, name));
});
afterEach(() => jest.restoreAllMocks());

/** No looping, spring or decay animation was started, and no confetti is in the tree. */
function expectCalm() {
  for (const [i, name] of ANIMATIONS.entries()) {
    if (spies[i]!.mock.calls.length) throw new Error(`${name} was called ${spies[i]!.mock.calls.length} time(s) with motion off`);
  }
  expect(screen.queryAllByTestId("confetti", hidden)).toHaveLength(0);
}

/** The first locked text is awaited (data load); every other one must already be there. */
async function expectLocked(texts: string[]) {
  expect(await screen.findByText(texts[0]!)).toBeOnTheScreen();
  for (const t of texts.slice(1)) expect(screen.getByText(t)).toBeOnTheScreen();
}

describe("reduced motion: screens (UI-016)", () => {
  it("useMotionEnabled is false under Jest, so these renders take the reduced-motion path", () => {
    // Guard: a MotionOverride above the screens would make this whole file meaningless.
    expect(process.env.NODE_ENV).toBe("test");
  });

  it("Home (Ana, November): final totals at once, no spring, loop or confetti", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({
      "GET /api/summary": { status: 200, body: SUMMARY },
      "GET /api/budgets": { status: 200, body: BUDGETS },
      "GET /api/streak": { status: 200, body: STREAK },
      "GET /api/ai/status": AI_ON,
    });
    await renderWithClient(<HomeScreen />);
    await expectLocked(["Spent €1,200.30", "Income €2,500.00", "Net +€1,299.70"]);
    expect(screen.getByTestId("home-spent")).toHaveTextContent("Spent €1,200.30");
    await screen.findByRole("button", { name: "4-day streak" });
    await screen.findByTestId("health-ring");
    expectCalm();
  });

  it("Budgets: rows and the worried strip at once", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({
      "GET /api/budgets": { status: 200, body: BUDGETS },
      "GET /api/categories": { status: 200, body: { items: ANA_CATEGORIES } },
    });
    await renderWithClient(<BudgetsScreen />);
    await expectLocked(["Eating out is €16.00 over."]);
    expect(screen.getAllByTestId("budget-row")).toHaveLength(2);
    expect(StyleSheet.flatten(screen.getAllByTestId("budget-bar-fill")[0]!.props.style).width).toBe("80%");
    expectCalm();
  });

  it("Transactions: November rows at once, no new-row pop", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({
      "GET /api/categories": { status: 200, body: { items: ANA_CATEGORIES } },
      "GET /api/accounts": { status: 200, body: { items: [] } },
      "GET /api/bank/connections": { status: 200, body: { items: [] } },
      "GET /api/transactions": { status: 200, body: { items: anaNovember(), nextCursor: null } },
    });
    await renderWithClient(<TransactionsScreen />);
    await expectLocked(["Starbucks"]);
    expect(screen.getAllByTestId("transaction-row").length).toBeGreaterThan(5);
    expect(screen.queryAllByTestId("row-flash", hidden)).toHaveLength(0);
    expectCalm();
  });

  it("transaction/new: a save into a 3-day milestone celebrates without confetti or springs", async () => {
    let posted = false;
    const calls = mockFetch({
      "GET /api/accounts": { status: 200, body: { items: [{ id: "acc-cash", name: "Cash", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }] } },
      "GET /api/categories": { status: 200, body: { items: [{ id: "cat-eat", name: "Eating out", icon: "restaurant", color: "#EF6C00" }] } },
      "GET /api/streak": () => ({ status: 200, body: { ...STREAK, current: posted ? 3 : 2, todayLogged: posted } }),
      "POST /api/transactions": () => {
        posted = true;
        return {
          status: 201,
          body: { id: "tx-new", accountId: "acc-cash", date: "2026-11-20", amount: -450, currency: "EUR", description: "Coffee", categoryId: "cat-eat", note: null, source: "manual" },
        };
      },
    });
    await renderWithClient(
      <>
        <NewTransactionScreen />
        <CelebrationHost />
      </>,
    );
    await fireEvent.changeText(await screen.findByLabelText("Amount"), "4.50");
    await fireEvent.changeText(screen.getByLabelText("Description"), "Coffee");
    await fireEvent.press(await screen.findByRole("radio", { name: "Eating out" }));
    // The streak before the save (2, not logged today) is known before Save is pressed.
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith("/api/streak"))).toHaveLength(1));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const sheet = within(await screen.findByTestId("celebration"));
    expect(sheet.getByText("3-day streak!")).toBeOnTheScreen();
    expect(sheet.getByTestId("clink-cheer", hidden)).toBeTruthy();
    expect(within(screen.getByTestId("toast")).getByText("Transaction added")).toBeOnTheScreen();
    expectCalm();
  });

  it("import result: the locked result line and Clink cheer, no confetti", async () => {
    mockFetch({
      "GET /api/accounts": { status: 200, body: { items: [{ id: "acc-eur", name: "Revolut EUR", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }] } },
      "POST /api/imports/revolut-csv": { status: 200, body: { imported: 6, duplicates: 0, skipped: 2 } },
    });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///statement.csv", name: "revolut-2026-11.csv", mimeType: "text/csv" }],
    });
    await renderWithClient(<ImportScreen />);
    await expectLocked(["Revolut app → Account → Statement → Excel/CSV"]);
    await fireEvent.press(await screen.findByRole("radio", { name: "Revolut EUR" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose CSV file" }));
    expect(await screen.findByText("6 imported · 0 duplicates · 2 skipped (pending or reverted)")).toBeOnTheScreen();
    expect(within(screen.getByTestId("import-result")).getByTestId("clink-cheer", hidden)).toBeTruthy();
    expectCalm();
  });

  it("Insights ready: every section at once, static AI marks", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({
      "GET /api/ai/status": AI_ON,
      "GET /api/categories": { status: 200, body: { items: ANA_CATEGORIES } },
      "GET /api/summary": { status: 200, body: SUMMARY },
      "GET /api/budgets": { status: 200, body: BUDGETS },
      "GET /api/insights": { status: 200, body: { status: "ready", month: "2026-11", insights: INSIGHTS, generatedAt: new Date().toISOString(), stale: false } },
    });
    await renderWithClient(<InsightsScreen />);
    await expectLocked([INSIGHTS.summary, "Cook twice a week", "AI answers can be wrong. Only totals by category and merchant are shared, never account numbers."]);
    expectCalm();
  });

  it("AuthScreen (Log in): the heading and copy at first render, no line-rise", async () => {
    mockFetch({});
    await render(<LoginScreen />);
    // Synchronous: no await before these reads.
    for (const t of ["Log in to Money Tracker", "Welcome back. Your money, at a glance.", "Email", "Password", "Log in"]) {
      expect(screen.getByText(t)).toBeOnTheScreen();
    }
    expect(screen.getByRole("header", { name: "Log in to Money Tracker" })).toBeOnTheScreen();
    expectCalm();
  });
});

describe("reduced motion: sheets and toasts fade only (UI-016, §8.5)", () => {
  const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};
  const translates = (style: { transform?: unknown }) =>
    Array.isArray(style.transform) && style.transform.some((t: Record<string, unknown>) => "translateY" in t);

  it("BottomSheet opened with motion off animates opacity, never translateY", async () => {
    await render(
      <MotionOverride value={false}>
        <BottomSheet visible title="Your streak" onClose={jest.fn()} testID="sheet">
          <Text>Body</Text>
        </BottomSheet>
      </MotionOverride>,
    );
    const style = flat("sheet");
    expect(style).toHaveProperty("opacity");
    expect(translates(style)).toBe(false);
    expectCalm();
  });

  it("BottomSheet with motion on slides (control for the assertion above)", async () => {
    await render(
      <MotionOverride value={true}>
        <BottomSheet visible title="Your streak" onClose={jest.fn()} testID="sheet">
          <Text>Body</Text>
        </BottomSheet>
      </MotionOverride>,
    );
    expect(translates(flat("sheet"))).toBe(true);
    // The spies do see animations when motion is on.
    expect(Reanimated.withSpring).toHaveBeenCalled();
  });

  function Show({ message }: { message: string }) {
    const toast = useToast();
    useEffect(() => toast({ message, action: { label: "Undo", onPress: () => undefined } }), [toast, message]);
    return null;
  }
  const withToasts = (ui: ReactElement, motion: boolean) => (
    <MotionOverride value={motion}>
      <ToastProvider>{ui}</ToastProvider>
    </MotionOverride>
  );

  it("Toast opened with motion off animates opacity, never translateY", async () => {
    await render(withToasts(<Show message="Transaction deleted" />, false));
    const style = flat("toast");
    expect(style).toHaveProperty("opacity");
    expect(translates(style)).toBe(false);
    expectCalm();
  });

  it("Toast with motion on rises (control)", async () => {
    await render(withToasts(<Show message="Transaction deleted" />, true));
    expect(translates(flat("toast"))).toBe(true);
  });
});
