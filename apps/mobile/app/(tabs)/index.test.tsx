import { fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import { palette } from "../../lib/theme";
import HomeScreen from "./index";

let mockMonth = "2026-11";
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ month: mockMonth }),
}));

const NOVEMBER = {
  month: "2026-11",
  currency: "EUR",
  income: 250000,
  spent: 120030,
  net: 129970,
  hasTransactions: true,
  byCategory: [
    { categoryId: "c-housing", name: "Housing", color: "#6a4ce2", amount: 65000 },
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", amount: 24000 },
    { categoryId: "c-shopping", name: "Shopping", color: "#00b894", amount: 12302 },
    { categoryId: "c-eating", name: "Eating out", color: "#f47230", amount: 7600 },
    { categoryId: "c-transport", name: "Transport", color: "#257de0", amount: 7430 },
    { categoryId: "c-subs", name: "Subscriptions", color: "#ec4647", amount: 2498 },
    { categoryId: null, name: "Uncategorised", color: null, amount: 1200 },
  ],
  trend: [
    { month: "2026-06", income: 0, spent: 0 },
    { month: "2026-07", income: 0, spent: 0 },
    { month: "2026-08", income: 0, spent: 0 },
    { month: "2026-09", income: 0, spent: 2498 },
    { month: "2026-10", income: 0, spent: 2498 },
    { month: "2026-11", income: 250000, spent: 120030 },
  ],
};

// Ana, November 2026 (§12 seed): Groceries €240.00 of €300.00, Eating out €76.00 of €60.00.
const BUDGETS = {
  currency: "EUR",
  items: [
    { categoryId: "c-eating", name: "Eating out", color: "#f47230", fromMonth: "2026-11", budget: 6000, spent: 7600, remaining: -1600, percent: 127, status: "over" },
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", fromMonth: "2026-11", budget: 30000, spent: 24000, remaining: 6000, percent: 80, status: "ok" },
  ],
};
const AI_ON = { status: 200, body: { enabled: true, consented: false, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } } };
const hidden = { includeHiddenElements: true } as const;
const flat = (style: unknown): Record<string, unknown> =>
  Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {});

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
/** Every testID and text string in render order (depth first). */
function renderOrder(): string[] {
  const out: string[] = [];
  const walk = (n: Node | Node[] | string | null) => {
    if (n == null) return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (typeof n === "string") return void out.push(n);
    if (typeof n.props.testID === "string") out.push(`#${n.props.testID}`);
    if (typeof n.props.accessibilityLabel === "string") out.push(`@${n.props.accessibilityLabel}`);
    (n.children ?? []).forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  return out;
}

describe("Home tab", () => {
  beforeEach(() => {
    mockMonth = "2026-11";
    (router.push as jest.Mock).mockClear();
  });

  it("shows Spent, Income and Net for the month", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("Spent €1,200.30")).toBeOnTheScreen();
    expect(screen.getByText("Income €2,500.00")).toBeOnTheScreen();
    expect(screen.getByText("Net +€1,299.70")).toBeOnTheScreen();
  });

  it("shows the decorative logo mark left of the greeting", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    const logo = screen.getByTestId("app-logo", { includeHiddenElements: true });
    expect(logo.props.style).toMatchObject({ width: 28, height: 28 });
    expect(logo.props.accessible).toBe(false);
    expect(logo.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("logo-bg", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByLabelText("Money Tracker")).toBeNull();
    const greeting = screen.getByText(/^Good (morning|afternoon|evening)$/);
    const bar = logo.parent!;
    expect(bar.children.indexOf(logo)).toBeLessThan(bar.children.indexOf(greeting));
  });

  it("marks the AI entry points with decorative AiMarks when AI is on", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/ai/status": { status: 200, body: { enabled: true, consented: false, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } } },
    });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    const hidden = { includeHiddenElements: true } as const;
    const header = within(await screen.findByRole("button", { name: "Insights" })).getByTestId("ai-mark", hidden);
    expect(header.props).toMatchObject({ accessible: false, importantForAccessibility: "no-hide-descendants", style: { width: 22, height: 22 } });
    const quick = within(screen.getByRole("button", { name: "See insights" })).getByTestId("ai-mark", hidden);
    expect(quick.props).toMatchObject({ accessible: false, style: { width: 28, height: 28 } });
    expect(within(quick).getByTestId("ai-mark-idle", hidden)).toBeTruthy();
    expect(within(screen.getByRole("button", { name: "See insights" })).getByText("Insights")).toBeOnTheScreen();
    // Every Home AiMark sits next to text, so none announces "AI".
    expect(screen.queryAllByLabelText("AI")).toHaveLength(0);
  });

  it("tags the spent total text node home-spent", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    expect(screen.getByTestId("home-spent")).toHaveTextContent("Spent €1,200.30");
  });

  it("draws 7 category segments with the legend in byCategory order", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findAllByTestId("category-segment")).toHaveLength(7);
    const legend = screen.getAllByTestId("category-legend-item");
    expect(legend.map((l) => within(l).getByTestId("legend-name").props.children)).toEqual(
      NOVEMBER.byCategory.map((c) => c.name),
    );
    expect(screen.getAllByTestId("trend-month")).toHaveLength(6);
  });

  it("opens the Transactions tab filtered to a category and month from the legend", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    const groceries = (await screen.findAllByTestId("category-legend-item"))[1]!;
    await fireEvent.press(groceries);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/transactions",
      params: { month: "2026-11", category: "c-groceries" },
    });
  });

  it("shows the empty month state with Add transaction and no chart", async () => {
    mockMonth = "2026-10";
    mockFetch({
      "GET /api/summary": {
        status: 200,
        body: { ...NOVEMBER, month: "2026-10", income: 0, spent: 0, net: 0, byCategory: [], trend: NOVEMBER.trend.map((t) => ({ ...t, income: 0, spent: 0 })) },
      },
    });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("No transactions in October 2026")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Add transaction" })).toBeOnTheScreen();
    expect(screen.queryAllByTestId("category-segment")).toHaveLength(0);
    expect(screen.queryAllByTestId("trend-month")).toHaveLength(0);
    expect(screen.getByTestId("clink-sleepy", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows Clink oops and Couldn't load the summary. on a load error", async () => {
    mockFetch({ "GET /api/summary": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("Couldn't load the summary.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", { includeHiddenElements: true })).toBeTruthy();
  });

  it("tells a brand-new user there are no transactions yet", async () => {
    mockMonth = "2026-12";
    mockFetch({
      "GET /api/summary": { status: 200, body: { ...NOVEMBER, month: "2026-12", income: 0, spent: 0, net: 0, byCategory: [], hasTransactions: false } },
    });
    await renderWithClient(<HomeScreen />);
    expect(await screen.findByText("No transactions yet")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-sleepy", { includeHiddenElements: true })).toBeTruthy();
    // The empty Home keeps a unique Add transaction button (ui-v2 §1.1).
    expect(screen.getAllByRole("button", { name: "Add transaction" })).toHaveLength(1);
  });

  it("warns about an expired bank connection and links to Banks", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/bank/connections": {
        status: 200,
        body: { items: [{ id: "b1", institutionId: "SI:Revolut", institutionName: "Revolut", status: "expired", validUntil: null, lastSyncedAt: null }] },
      },
    });
    await renderWithClient(<HomeScreen />);
    const banner = await screen.findByText("Revolut connection expired — Reconnect");
    await fireEvent.press(banner);
    expect(router.push).toHaveBeenCalledWith("/settings/banks");
  });

  it("shows no banner while connections are fine", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/bank/connections": {
        status: 200,
        body: { items: [{ id: "b1", institutionId: "SI:Revolut", institutionName: "Revolut", status: "active", validUntil: null, lastSyncedAt: null }] },
      },
    });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    expect(screen.queryByText(/connection expired/)).toBeNull();
  });
  it("puts the streak chip in the top bar between the greeting and Insights", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/streak": { status: 200, body: { current: 4, todayLogged: true, today: "2026-11-20", days: STREAK_DAYS } },
      "GET /api/ai/status": { status: 200, body: { enabled: true, consented: false, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } } },
    });
    await renderWithClient(<HomeScreen />);
    const chip = await screen.findByRole("button", { name: "4-day streak" });
    const insights = await screen.findByRole("button", { name: "Insights" });
    const greeting = screen.getByText(/^Good (morning|afternoon|evening)$/);
    const bar = greeting.parent!;
    const index = (el: typeof chip) => {
      let node = el;
      while (node.parent && node.parent !== bar) node = node.parent;
      return bar.children.indexOf(node);
    };
    expect(index(greeting)).toBeLessThan(index(chip));
    expect(index(chip)).toBeLessThan(index(insights));
  });

  it("hides the streak chip silently when the streak fails, and renders everything else", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/streak": { status: 500, body: { error: "boom" } },
    });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    expect(await screen.findAllByTestId("category-segment")).toHaveLength(7);
    expect(screen.getAllByTestId("trend-month")).toHaveLength(6);
    expect(screen.getByText(/^Good (morning|afternoon|evening)$/)).toBeOnTheScreen();
    expect(screen.queryByTestId("streak-chip")).toBeNull();
    expect(screen.queryByText(/boom|Couldn't load/)).toBeNull();
  });

  it("lays out the sections in the UI-008 order", async () => {
    mockFetch({
      "GET /api/summary": { status: 200, body: NOVEMBER },
      "GET /api/budgets": { status: 200, body: BUDGETS },
      "GET /api/ai/status": AI_ON,
      "GET /api/insights": { status: 200, body: { month: "2026-11", summary: "A calm month.", tips: [], generatedAt: "2026-12-01T10:00:00Z", cached: true } },
      "GET /api/streak": { status: 200, body: { current: 4, todayLogged: true, today: "2026-11-20", days: STREAK_DAYS } },
      "GET /api/bank/connections": {
        status: 200,
        body: { items: [{ id: "b1", institutionId: "SI:Revolut", institutionName: "Revolut", status: "expired", validUntil: null, lastSyncedAt: null }] },
      },
    });
    await renderWithClient(<HomeScreen />);
    await screen.findByTestId("health-ring");
    await screen.findByTestId("streak-chip");
    await screen.findByTestId("insights-card");
    await screen.findByText("Revolut connection expired — Reconnect");
    const order = renderOrder();
    const at = (marker: string | RegExp) => {
      const i = order.findIndex((x) => (typeof marker === "string" ? x === marker : marker.test(x)));
      if (i < 0) throw new Error(`missing ${marker}`);
      return i;
    };
    const sequence = [
      at("#app-logo"),
      at(/^Good (morning|afternoon|evening)$/),
      at("#streak-chip"),
      at("@Insights"),
      at("@Previous month"),
      at("Revolut connection expired — Reconnect"),
      at("#home-hero"),
      at("#home-quick-actions"),
      at("#health-ring"),
      at("#insights-card"),
      at("Where it went"),
      at("Last 6 months"),
    ];
    expect([...sequence].sort((a, b) => a - b)).toEqual(sequence);
    // The Insights header button is in the top bar, before the month switcher.
    expect(within(screen.getByRole("button", { name: "Insights" })).getByTestId("ai-mark", hidden)).toBeTruthy();
  });

  it("puts the locked totals in the hero card on a 6 px primary lip", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER }, "GET /api/budgets": { status: 200, body: BUDGETS } });
    await renderWithClient(<HomeScreen />);
    const hero = await screen.findByTestId("home-hero");
    expect(within(hero).getByText("Spent €1,200.30")).toBeOnTheScreen();
    expect(within(hero).getByText("Income €2,500.00")).toBeOnTheScreen();
    expect(within(hero).getByText("Net +€1,299.70")).toBeOnTheScreen();
    expect(within(hero).getByTestId("home-spent")).toHaveTextContent("Spent €1,200.30");
    const heroLip = screen.getByTestId("home-hero-lip");
    expect(flat(heroLip.props.style)).toMatchObject({ backgroundColor: "#5B3DF5", paddingBottom: 6, borderRadius: 28 });
    expect(flat(hero.props.style)).toMatchObject({ borderRadius: 28, padding: 24 });
    expect(hero.parent).toBe(heroLip);
  });

  it("shows 3 chunky quick action tiles with the AI labels when AI is on", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER }, "GET /api/ai/status": AI_ON });
    await renderWithClient(<HomeScreen />);
    await screen.findByRole("button", { name: "See insights" });
    const tiles = screen.getAllByTestId("quick-action");
    expect(tiles.map((t) => t.props.accessibilityLabel)).toEqual(["New transaction", "Upload a statement or receipt", "See insights"]);
    expect(tiles.map((t) => within(t).getByTestId("quick-action-label").props.children)).toEqual(["New", "Upload", "Insights"]);
    expect(within(tiles[2]!).getByTestId("ai-mark", hidden).props.accessible).toBe(false);
    for (const [i, tile] of tiles.entries()) {
      expect(flat(tile.props.style)).toMatchObject({ paddingBottom: 4, backgroundColor: i === 0 ? palette.light.primaryLip : palette.light.outline });
      const face = tile.children[0] as unknown as { props: { style: unknown } };
      const faceStyle = flat(face.props.style);
      expect((faceStyle.minHeight as number) + 4).toBe(96);
      expect(faceStyle.backgroundColor).toBe(i === 0 ? palette.light.primary : palette.light.surface);
      expect(flat(within(tile).getByTestId("quick-action-icon").props.style)).toMatchObject({ width: 48, height: 48, borderRadius: 14 });
      const label = within(tile).getByTestId("quick-action-label");
      expect(label.props).toMatchObject({ numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.85 });
      expect(flat(label.props.style)).toMatchObject({ fontFamily: expect.stringContaining("Nunito_800ExtraBold"), fontSize: 13 });
    }
  });

  it("shows Import CSV and Budgets tiles when AI is off", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER } });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    expect(screen.getAllByTestId("quick-action").map((t) => t.props.accessibilityLabel)).toEqual(["New transaction", "Import CSV", "Budgets"]);
  });

  it("shows the health ring 1 of 2 for Ana's November budgets and opens Budgets for the month", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER }, "GET /api/budgets": { status: 200, body: BUDGETS } });
    await renderWithClient(<HomeScreen />);
    const ring = await screen.findByTestId("health-ring");
    expect(ring.props.accessibilityLabel).toBe("1 of 2 budgets on track");
    expect(within(ring).getByText("1 of 2", hidden)).toBeTruthy();
    expect(screen.getAllByTestId("health-row", hidden).map((r) => within(r).getByTestId("health-row-name", hidden).props.children)).toEqual([
      "Eating out",
      "Groceries",
    ]);
    await fireEvent.press(ring);
    expect(router.push).toHaveBeenCalledWith({ pathname: "/budgets", params: { month: "2026-11" } });
  });

  it("renders no health ring and no error when there are no budgets", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER }, "GET /api/budgets": { status: 200, body: { currency: "EUR", items: [] } } });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    await screen.findAllByTestId("trend-month");
    expect(screen.queryByTestId("health-ring")).toBeNull();
    expect(screen.queryByText(/Couldn't load/)).toBeNull();
  });

  it("renders no health ring when budgets fail to load, and no error", async () => {
    mockFetch({ "GET /api/summary": { status: 200, body: NOVEMBER }, "GET /api/budgets": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<HomeScreen />);
    await screen.findByText("Spent €1,200.30");
    expect(screen.queryByTestId("health-ring")).toBeNull();
    expect(screen.queryByText(/Couldn't load|boom/)).toBeNull();
  });
});
