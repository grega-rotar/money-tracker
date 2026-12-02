import { fireEvent, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { palette } from "../lib/theme";
import { type } from "../lib/tokens";
import { mockFetch } from "../test/mock-fetch";
import { renderWithClient } from "../test/render";
import InsightsScreen from "./insights";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ month: "2026-11" }),
}));

const AI_ON = { enabled: true, consented: true, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } };
const CATEGORIES = [
  { id: "c-groceries", name: "Groceries", icon: "cart", color: "#008a17" },
  { id: "c-eating", name: "Eating out", icon: "restaurant", color: "#f47230" },
];
const SUMMARY = {
  month: "2026-11",
  currency: "EUR",
  income: 250000,
  spent: 120030,
  net: 129970,
  hasTransactions: true,
  byCategory: [
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", amount: 24000 },
    { categoryId: "c-eating", name: "Eating out", color: "#f47230", amount: 7600 },
  ],
  trend: [],
};
const INSIGHTS = {
  headline: "Eating out is up this month",
  summary: "You spent €1,200 in November, €140 more than October, mostly on Eating out.",
  changes: [{ category: "Eating out", direction: "up", text: "€76 vs €20 in October." }],
  unusual: [{ merchant: "IKEA", text: "A one-off €123 purchase." }],
  subscriptions: [{ name: "Spotify", text: "€10.99 every month." }],
  budgetRisks: [{ category: "Groceries", level: "watch", text: "80% used with a week to go." }],
  tips: [
    { title: "Cook twice a week", text: "Could save about €40.", category: "Eating out" },
    { title: "Check Spotify", text: "Do you still use it?", category: null },
    { title: "Plan groceries", text: "One big shop beats five small ones.", category: "Groceries" },
  ],
};

function routes(insights: { status: number; body: unknown }, extra: Parameters<typeof mockFetch>[0] = {}) {
  return mockFetch({
    "GET /api/ai/status": { status: 200, body: AI_ON },
    "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
    "GET /api/summary": { status: 200, body: SUMMARY },
    "GET /api/budgets": {
      status: 200,
      body: { currency: "EUR", items: [{ categoryId: "c-groceries", name: "Groceries", color: "#008a17", fromMonth: "2026-11", budget: 30000, spent: 24000, remaining: 6000, percent: 80, status: "warning" }] },
    },
    "GET /api/insights": insights,
    ...extra,
  });
}

const READY = { status: 200, body: { status: "ready", month: "2026-11", insights: INSIGHTS, generatedAt: new Date().toISOString(), stale: false } };

describe("Insights screen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("says insights aren't available when AI is off, and never asks for them", async () => {
    const calls = mockFetch({ "GET /api/ai/status": { status: 200, body: { ...AI_ON, enabled: false } } });
    await renderWithClient(<InsightsScreen />);
    expect(await screen.findByText("Insights aren't available right now.")).toBeOnTheScreen();
    expect(calls.some((c) => c.path.startsWith("/api/insights"))).toBe(false);
  });

  it("asks for consent before anything is sent to the model", async () => {
    let consented = false;
    const calls = routes(READY, {
      "GET /api/ai/status": () => ({ status: 200, body: { ...AI_ON, consented } }),
      "POST /api/ai/consent": () => {
        consented = true;
        return { status: 200, body: { consented: true } };
      },
    });
    await renderWithClient(<InsightsScreen />);
    expect(await screen.findByTestId("ai-consent")).toBeOnTheScreen();
    expect(calls.some((c) => c.path.startsWith("/api/insights"))).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));
    expect(await screen.findByTestId("insights-summary")).toBeOnTheScreen();
  });

  it("renders every section from the cached insights", async () => {
    routes(READY);
    await renderWithClient(<InsightsScreen />);
    const summary = await screen.findByTestId("insights-summary");
    expect(within(summary).getByText(INSIGHTS.summary)).toBeOnTheScreen();
    expect(within(summary).getByText("Updated just now")).toBeOnTheScreen();
    for (const id of ["insights-where", "insights-changes", "insights-unusual", "insights-subscriptions", "insights-budget-risk", "insights-tips", "insights-ask"]) {
      expect(await screen.findByTestId(id)).toBeOnTheScreen();
    }
    expect(screen.getByText("Cook twice a week")).toBeOnTheScreen();
    expect(screen.getByText("AI answers can be wrong. Only totals by category and merchant are shared, never account numbers.")).toBeOnTheScreen();
  });

  it("drills into Transactions from a change and from an unusual spend", async () => {
    routes(READY);
    await renderWithClient(<InsightsScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Eating out. €76 vs €20 in October." }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/transactions", params: { month: "2026-11", category: "c-eating" } });
    await fireEvent.press(screen.getByRole("button", { name: "IKEA. A one-off €123 purchase." }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/transactions", params: { month: "2026-11", q: "IKEA" } });
  });

  it("answers a suggested question with tappable categories", async () => {
    const calls = routes(READY, {
      "POST /api/insights/ask": {
        status: 200,
        body: { answer: "Eating out grew the most. Cooking at home twice a week would save about €40.", categories: [{ id: "c-eating", name: "Eating out", color: "#f47230" }] },
      },
    });
    await renderWithClient(<InsightsScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Where can I save?" }));
    const answer = await screen.findByTestId("ask-answer");
    expect(within(answer).getByText(/Eating out grew the most/)).toBeOnTheScreen();
    expect(calls.find((c) => c.path === "/api/insights/ask")!.body).toEqual({ month: "2026-11", question: "Where can I save?" });
    await fireEvent.press(within(answer).getByRole("button", { name: "Eating out" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/transactions", params: { month: "2026-11", category: "c-eating" } });
  });

  it("shows an inline error when the answer fails", async () => {
    routes(READY, { "POST /api/insights/ask": { status: 504, body: { error: "Claude took too long. Try a smaller file.", code: "AI_TIMEOUT" } } });
    await renderWithClient(<InsightsScreen />);
    await fireEvent.changeText(await screen.findByLabelText("Your question"), "How much on coffee?");
    await fireEvent.press(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Couldn't get an answer. Try again.")).toBeOnTheScreen();
  });

  it("shows the thinking state while the month is being analysed", async () => {
    routes({ status: 202, body: { status: "pending", month: "2026-11" } });
    await renderWithClient(<InsightsScreen />);
    expect(await screen.findByTestId("insights-thinking")).toBeOnTheScreen();
    expect(screen.getByText("Looking at your month…")).toBeOnTheScreen();
    expect(screen.queryByTestId("insights-tips")).toBeNull();
  });

  it("marks the thinking state with a thinking AiMark inside the labelled progressbar", async () => {
    routes({ status: 202, body: { status: "pending", month: "2026-11" } });
    await renderWithClient(<InsightsScreen />);
    const thinking = await screen.findByTestId("insights-thinking");
    expect(within(thinking).getByTestId("ai-mark-thinking", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Looking at your month…" })).toBeOnTheScreen();
  });

  it("heads the ready summary with a decorative idle AiMark and the AI badge", async () => {
    routes(READY);
    await renderWithClient(<InsightsScreen />);
    const summary = await screen.findByTestId("insights-summary");
    expect(within(summary).getByTestId("ai-mark-idle", { includeHiddenElements: true })).toBeTruthy();
    const mark = within(summary).getByTestId("ai-mark", { includeHiddenElements: true });
    expect(mark.props.accessible).toBe(false);
    expect(mark.props.style).toMatchObject({ width: 20, height: 20 });
    expect(within(summary).getAllByText("AI")).toHaveLength(1);
  });

  it("puts an AiMark labelled AI in the 36 px answer avatar", async () => {
    routes(READY, { "POST /api/insights/ask": { status: 200, body: { answer: "Eating out grew the most.", categories: [] } } });
    await renderWithClient(<InsightsScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Where can I save?" }));
    await screen.findByTestId("ask-answer");
    const mark = screen.getByRole("image", { name: "AI" });
    expect(mark.props.testID).toBe("ai-mark");
    expect(mark.props.style).toMatchObject({ width: 28, height: 28 });
  });

  it("the unavailable and empty states show an AiMark 56 labelled AI", async () => {
    mockFetch({ "GET /api/ai/status": { status: 200, body: { ...AI_ON, enabled: false } } });
    await renderWithClient(<InsightsScreen />);
    await screen.findByText("Insights aren't available right now.");
    expect(screen.getByRole("image", { name: "AI" }).props.style).toMatchObject({ width: 56, height: 56 });
    expect(screen.getByTestId("ai-mark-idle", { includeHiddenElements: true })).toBeTruthy();
  });

  it("AI_UNAVAILABLE shows the AiMark empty state", async () => {
    routes({ status: 503, body: { error: "AI is unavailable", code: "AI_UNAVAILABLE" } });
    await renderWithClient(<InsightsScreen />);
    await screen.findByText("Insights aren't available right now.");
    expect(screen.getByRole("image", { name: "AI" }).props.testID).toBe("ai-mark");
    expect(screen.queryAllByTestId(/^clink-/, { includeHiddenElements: true })).toHaveLength(0);
  });

  it("any other load error shows InlineRetry with Clink oops", async () => {
    routes({ status: 500, body: { error: "boom" } });
    await renderWithClient(<InsightsScreen />);
    expect(await screen.findByText("Couldn't load insights.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", { includeHiddenElements: true })).toBeTruthy();
  });

  it("an empty month shows the AiMark empty state", async () => {
    routes({ status: 200, body: { status: "empty", month: "2026-11" } });
    await renderWithClient(<InsightsScreen />);
    await screen.findByText("Not enough transactions in November 2026 yet.");
    expect(screen.getByRole("image", { name: "AI" }).props.testID).toBe("ai-mark");
  });

  it("the consent card leads with a decorative AiMark 24", async () => {
    routes(READY, { "GET /api/ai/status": { status: 200, body: { ...AI_ON, consented: false } } });
    await renderWithClient(<InsightsScreen />);
    const card = await screen.findByTestId("ai-consent");
    const mark = within(card).getByTestId("ai-mark", { includeHiddenElements: true });
    expect(mark.props.accessible).toBe(false);
    expect(mark.props.style).toMatchObject({ width: 24, height: 24 });
    expect(within(card).queryAllByLabelText("AI")).toHaveLength(0);
  });

  it("explains an empty month", async () => {
    routes({ status: 200, body: { status: "empty", month: "2026-11" } });
    await renderWithClient(<InsightsScreen />);
    expect(await screen.findByText("Not enough transactions in November 2026 yet.")).toBeOnTheScreen();
  });

  it("refreshes on demand", async () => {
    const calls = routes(READY, { "POST /api/insights/refresh": { status: 202, body: { status: "pending", month: "2026-11" } } });
    await renderWithClient(<InsightsScreen />);
    await screen.findByTestId("insights-summary");
    await fireEvent.press(screen.getByRole("button", { name: "Refresh insights" }));
    expect(calls.find((c) => c.path === "/api/insights/refresh")!.body).toEqual({ month: "2026-11" });
  });
  describe("UI-013 restyle", () => {
    type Host = { type: string; props: Record<string, any>; children?: (Host | string)[] };
    const hidden = { includeHiddenElements: true };
    const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
    const argb = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) | 0;
    function findHosts(node: Host, kind: string, out: Host[] = []): Host[] {
      if (node.type === kind) out.push(node);
      for (const ch of node.children ?? []) if (typeof ch !== "string") findHosts(ch, kind, out);
      return out;
    }

    it("draws a 2 px aiFrom→aiTo 135° gradient border around a surface summary", async () => {
      routes(READY);
      await renderWithClient(<InsightsScreen />);
      const summary = await screen.findByTestId("insights-summary");
      const border = within(summary).getByTestId("ai-gradient-border", hidden) as unknown as Host;
      const grads = findHosts(border, "RNSVGLinearGradient");
      expect(grads).toHaveLength(1);
      const g = grads[0]!.props;
      expect(g.gradient).toEqual([0, argb("#06B6D4"), 1, argb("#6D5DFC")]);
      // 135°: top-left → bottom-right.
      expect([g.x1, g.y1, g.x2, g.y2].map(String)).toEqual(["0", "0", "1", "1"]);
      const face = within(summary).getByTestId("insights-summary-face");
      expect(flat(face)).toMatchObject({ backgroundColor: palette.light.surface, margin: 2 });
      expect(flat(summary).padding ?? 0).toBe(0);
    });

    it("heads the summary with AiMark 20, the month overline in ai and Badge AI; title2 headline, body summary", async () => {
      routes(READY);
      await renderWithClient(<InsightsScreen />);
      const summary = await screen.findByTestId("insights-summary");
      expect(flat(within(summary).getByText("November 2026"))).toMatchObject({ color: "#A21CAF" });
      expect(within(summary).getByText("AI")).toBeOnTheScreen();
      expect(flat(within(summary).getByText(INSIGHTS.headline))).toMatchObject({ fontFamily: type.title2.fontFamily, fontSize: type.title2.fontSize });
      expect(flat(within(summary).getByText(INSIGHTS.summary))).toMatchObject({ fontSize: type.body.fontSize, fontFamily: type.body.fontFamily, lineHeight: type.body.lineHeight });
      expect(within(summary).getByText("Updated just now")).toBeOnTheScreen();
    });

    it("keeps the stale strip copy", async () => {
      routes({ status: 200, body: { ...READY.body, stale: true } });
      await renderWithClient(<InsightsScreen />);
      const summary = await screen.findByTestId("insights-summary");
      expect(within(summary).getByText("Your transactions changed since this was written.")).toBeOnTheScreen();
      expect(within(summary).getByRole("button", { name: "Refresh" })).toBeOnTheScreen();
    });

    it("each tip is a lipped card with a 32 px Gold number badge, the title and the category Pill", async () => {
      routes(READY);
      await renderWithClient(<InsightsScreen />);
      const tips = await screen.findByTestId("insights-tips");
      const cards = within(tips).getAllByTestId("insight-tip");
      expect(cards).toHaveLength(3);
      const lips = within(tips).getAllByTestId("insight-tip-lip");
      expect(lips).toHaveLength(3);
      for (const l of lips) expect(flat(l)).toMatchObject({ backgroundColor: palette.light.outline, paddingBottom: 4 });
      const nums = within(tips).getAllByTestId("tip-number");
      expect(nums).toHaveLength(3);
      nums.forEach((n, i) => {
        expect(flat(n)).toMatchObject({ width: 32, height: 32, borderRadius: 16, backgroundColor: "#FFC21A" });
        const label = within(n).getByText(String(i + 1));
        expect(flat(label)).toMatchObject({ color: "#3A2A00" });
      });
      expect(within(cards[0]!).getByText("Cook twice a week")).toBeOnTheScreen();
      expect(within(cards[0]!).getByRole("button", { name: "Eating out" })).toBeOnTheScreen();
      expect(within(cards[1]!).queryAllByRole("button")).toHaveLength(0);
      expect(within(cards[2]!).getByRole("button", { name: "Groceries" })).toBeOnTheScreen();
    });

    it("shows Thinking dots while waiting, then the whole answer at once, with the disclaimer unchanged", async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => (release = r));
      const ANSWER = "You spent €650.00 on Housing in November 2026.";
      routes(READY, {
        "POST /api/insights/ask": async () => {
          await gate;
          return { status: 200, body: { answer: ANSWER, categories: [] } };
        },
      });
      await renderWithClient(<InsightsScreen />);
      await fireEvent.press(await screen.findByRole("button", { name: "Where can I save?" }));
      const thinking = await screen.findByRole("progressbar", { name: "Thinking" });
      // The dots variant: typing dots and the label, no AiMark.
      expect(within(thinking).getByText("Thinking")).toBeOnTheScreen();
      expect(within(thinking).queryAllByTestId(/^ai-mark/, hidden)).toHaveLength(0);
      release();
      const answer = await screen.findByTestId("ask-answer");
      expect(within(answer).getByText(ANSWER)).toBeOnTheScreen();
      expect(screen.queryByRole("progressbar", { name: "Thinking" })).toBeNull();
      expect(screen.getByText("AI answers can be wrong. Only totals by category and merchant are shared, never account numbers.")).toBeOnTheScreen();
    });

    it.each(["Where can I save?", "Why is this month different?", "How much on eating out?"])(
      "the chunky suggestion pill %s plays a selection haptic and asks that question",
      async (q) => {
        const calls = routes(READY, { "POST /api/insights/ask": { status: 200, body: { answer: "ok", categories: [] } } });
        await renderWithClient(<InsightsScreen />);
        const pill = await screen.findByRole("button", { name: q });
        // Chunky: a lip under the face.
        expect(within(pill).getByTestId(`suggestion-${ASK_SLUG(q)}-face`)).toBeTruthy();
        await fireEvent(pill, "pressIn");
        await fireEvent.press(pill);
        expect(Haptics.selectionAsync).toHaveBeenCalled();
        await screen.findByTestId("ask-answer");
        const ask = calls.filter((c) => c.path === "/api/insights/ask");
        expect(ask).toHaveLength(1);
        expect(ask[0]!.method).toBe("POST");
        expect(ask[0]!.body).toEqual({ month: "2026-11", question: q });
      },
    );
  });
});

const ASK_SLUG = (q: string) => q.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
