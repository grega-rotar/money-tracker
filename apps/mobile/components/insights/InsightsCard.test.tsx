import { fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import HomeScreen from "../../app/(tabs)/index";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import { InsightsCard } from "./InsightsCard";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ month: "2026-11" }),
}));

const AI_ON = { enabled: true, consented: true, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } };
const INSIGHTS = {
  headline: "Eating out is up this month",
  summary: "You spent €1,200 in November, mostly on Housing.",
  changes: [],
  unusual: [],
  subscriptions: [],
  budgetRisks: [],
  tips: [{ title: "Cook twice a week", text: "Saves about €40.", category: null }],
};
const SUMMARY = {
  month: "2026-11",
  currency: "EUR",
  income: 250000,
  spent: 120030,
  net: 129970,
  hasTransactions: true,
  byCategory: [{ categoryId: "c-housing", name: "Housing", color: "#6a4ce2", amount: 120030 }],
  trend: [{ month: "2026-11", income: 250000, spent: 120030 }],
};

describe("AI entry points", () => {
  beforeEach(() => jest.clearAllMocks());

  it("Home shows no insights card, AI mark, Upload or Insights when AI is off", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: SUMMARY },
      "GET /api/ai/status": { status: 200, body: { ...AI_ON, enabled: false } },
    });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("Spent €1,200.30")).toBeOnTheScreen();
    expect(screen.queryByTestId("insights-card")).toBeNull();
    expect(screen.queryByRole("button", { name: "Insights" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Upload a statement or receipt" })).toBeNull();
    expect(screen.queryByRole("button", { name: "See insights" })).toBeNull();
    expect(screen.queryByTestId("ai-mark", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole("button", { name: "Import CSV" })).toBeOnTheScreen();
  });

  it("Home shows the insights card and AI quick actions when AI is on", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: SUMMARY },
      "GET /api/ai/status": { status: 200, body: AI_ON },
      "GET /api/insights": { status: 200, body: { status: "ready", month: "2026-11", insights: INSIGHTS, generatedAt: "2026-11-30T10:00:00Z", stale: false } },
    });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("Eating out is up this month")).toBeOnTheScreen();
    expect(screen.getByText("Cook twice a week")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Upload a statement or receipt" })).toBeOnTheScreen();
    // The header Insights button and the See insights quick action hold a decorative AiMark (22 and 28).
    const hidden = { includeHiddenElements: true } as const;
    const header = within(screen.getByRole("button", { name: "Insights" })).getByTestId("ai-mark", hidden);
    expect(header.props).toMatchObject({ accessible: false, style: { width: 22, height: 22 } });
    const quick = within(screen.getByRole("button", { name: "See insights" })).getByTestId("ai-mark", hidden);
    expect(quick.props).toMatchObject({ accessible: false, style: { width: 28, height: 28 } });
    // The card head: a decorative idle AiMark 18 beside the AI badge.
    const head = within(screen.getByTestId("insights-card")).getByTestId("ai-mark", hidden);
    expect(head.props).toMatchObject({ accessible: false, style: { width: 18, height: 18 } });
    expect(within(head).getByTestId("ai-mark-idle", hidden)).toBeTruthy();
    expect(screen.queryAllByLabelText("AI")).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("insights-card"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/insights", params: { month: "2026-11" } });
  });

  it("the card hides itself when the insights failed", async () => {
    mockFetch({
      "GET /api/ai/status": { status: 200, body: AI_ON },
      "GET /api/insights": { status: 200, body: { status: "failed", month: "2026-11", error: "x", errorCode: "AI_FAILED" } },
    });
    await renderWithClient(<InsightsCard month="2026-11" />);
    await screen.findByText(/./, {}, { timeout: 200 }).catch(() => undefined);
    expect(screen.queryByTestId("insights-card")).toBeNull();
  });

  it("the card asks for more transactions when the month has no spending", async () => {
    mockFetch({
      "GET /api/ai/status": { status: 200, body: AI_ON },
      "GET /api/insights": { status: 200, body: { status: "empty", month: "2026-11" } },
    });
    await renderWithClient(<InsightsCard month="2026-11" />);
    expect(await screen.findByText("Add a few more transactions and I'll tell you where your money goes.")).toBeOnTheScreen();
    expect(screen.queryByText("See all insights")).toBeNull();
  });

  it("the card offers to turn insights on before consent", async () => {
    const calls = mockFetch({ "GET /api/ai/status": { status: 200, body: { ...AI_ON, consented: false } } });
    await renderWithClient(<InsightsCard month="2026-11" />);
    expect(await screen.findByText("Turn on insights")).toBeOnTheScreen();
    expect(calls.some((c) => c.path.startsWith("/api/insights"))).toBe(false);
  });

  it("the card shows the thinking state while insights are being written", async () => {
    mockFetch({
      "GET /api/ai/status": { status: 200, body: AI_ON },
      "GET /api/insights": { status: 202, body: { status: "pending", month: "2026-11" } },
    });
    await renderWithClient(<InsightsCard month="2026-11" />);
    expect(await screen.findByText("Looking at your month…")).toBeOnTheScreen();
    const bar = screen.getByRole("progressbar", { name: "Looking at your month…" });
    expect(within(bar).getByTestId("ai-mark-thinking", { includeHiddenElements: true })).toBeTruthy();
  });
});
