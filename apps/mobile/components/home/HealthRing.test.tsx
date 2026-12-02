import { render, screen, within } from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";
import { durations, easings, MotionOverride } from "../../lib/motion";
import { palette } from "../../lib/theme";
import { HealthRing, RING_CIRCUMFERENCE, type HealthRingItem } from "./HealthRing";

const hidden = { includeHiddenElements: true } as const;
/** RNSVG's processed colour for a hex value. */
const brush = (hex: string) => ({ type: 0, payload: (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0 });
const flat = (style: unknown): Record<string, unknown> =>
  Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {});

// Ana, November 2026 (§12 seed): Groceries €240.00 of €300.00, Eating out €76.00 of €60.00.
const ANA: HealthRingItem[] = [
  { categoryId: "c-groceries", name: "Groceries", spent: 24000, budget: 30000 },
  { categoryId: "c-eating", name: "Eating out", spent: 7600, budget: 6000 },
];
const TODAY = "2026-12-02";

const fill = () => screen.getByTestId("health-ring-fill", hidden);
const offsetShare = () => Number(fill().props.strokeDashoffset) / RING_CIRCUMFERENCE;

describe("HealthRing", () => {
  afterEach(() => jest.restoreAllMocks());

  it("shows 1 of 2 budgets on track for Ana in November, with a coral fill at 50%", async () => {
    await render(<HealthRing items={ANA} month="2026-11" today={TODAY} onPress={() => {}} />);
    const ring = screen.getByTestId("health-ring");
    expect(ring.props.accessibilityLabel).toBe("1 of 2 budgets on track");
    expect(screen.getByLabelText("1 of 2 budgets on track")).toBeOnTheScreen();
    expect(within(ring).getByText("1 of 2", hidden)).toBeTruthy();
    expect(within(ring).getByText("budgets on track", hidden)).toBeTruthy();
    expect(fill().props.stroke).toEqual(brush(palette.light.fillOver));
    expect(palette.light.fillOver).toBe("#E0283A");
    const dash = ([] as unknown[]).concat(fill().props.strokeDasharray).map(Number);
    expect(dash[0]).toBeCloseTo(RING_CIRCUMFERENCE, 3);
    expect(offsetShare()).toBeCloseTo(0.5, 5);
    expect(screen.getByTestId("health-ring-track", hidden).props.stroke).toEqual(brush(palette.light.primarySoft));
  });

  it("lists the budgets over first, with dot, name and health word colours", async () => {
    await render(<HealthRing items={ANA} month="2026-11" today={TODAY} onPress={() => {}} />);
    const rows = screen.getAllByTestId("health-row", hidden);
    expect(rows).toHaveLength(2);
    const read = (row: (typeof rows)[number]) => {
      const name = within(row).getByTestId("health-row-name", hidden);
      const word = within(row).getByTestId("health-row-word", hidden);
      return {
        name: name.props.children,
        lines: name.props.numberOfLines,
        dot: flat(within(row).getByTestId("health-row-dot", hidden).props.style).backgroundColor,
        word: word.props.children,
        wordColor: flat(word.props.style).color,
      };
    };
    expect(rows.map(read)).toEqual([
      { name: "Eating out", lines: 1, dot: "#E0283A", word: "Over", wordColor: "#C62828" },
      { name: "Groceries", lines: 1, dot: "#0B8F68", word: "On track", wordColor: "#15803D" },
    ]);
    expect(screen.queryByTestId("health-more", hidden)).toBeNull();
  });

  it("caps the list at 3 rows (over, over, watch) and adds +2 more in primaryText", async () => {
    const at = (name: string, spent: number): HealthRingItem => ({ categoryId: name, name, spent, budget: 10000 });
    // November 2026 on 10 Nov: pace 33.3% (+5 → 38.3%).
    const five = [at("Transport", 1000), at("Rent", 12000), at("Groceries", 6000), at("Books", 500), at("Clothes", 10500)];
    await render(<HealthRing items={five} month="2026-11" today="2026-11-10" onPress={() => {}} />);
    const rows = screen.getAllByTestId("health-row", hidden);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => within(r).getByTestId("health-row-word", hidden).props.children)).toEqual(["Over", "Over", "Watch"]);
    expect(rows.map((r) => within(r).getByTestId("health-row-name", hidden).props.children)).toEqual(["Clothes", "Rent", "Groceries"]);
    const more = screen.getByTestId("health-more", hidden);
    expect(more.props.children).toBe("+2 more");
    expect(flat(more.props.style)).toMatchObject({ color: palette.light.primaryText, fontSize: 13 });
    expect(screen.getByTestId("health-ring").props.accessibilityLabel).toBe("2 of 5 budgets on track");
  });

  it("reads 1 of 1 with a full fillOk ring for one on-track budget", async () => {
    await render(<HealthRing items={[ANA[0]!]} month="2026-11" today={TODAY} onPress={() => {}} />);
    expect(within(screen.getByTestId("health-ring")).getByText("1 of 1", hidden)).toBeTruthy();
    expect(fill().props.stroke).toEqual(brush("#0B8F68"));
    expect(offsetShare()).toBeCloseTo(0, 5);
  });

  it("animates the offset with withTiming over durations.ring and easings.out when motion is on", async () => {
    const timing = jest.spyOn(Reanimated, "withTiming");
    await render(
      <MotionOverride value={true}>
        <HealthRing items={ANA} month="2026-11" today={TODAY} onPress={() => {}} />
      </MotionOverride>,
    );
    const call = timing.mock.calls.find(([, cfg]) => cfg?.duration === durations.ring);
    expect(durations.ring).toBe(700);
    expect(call).toBeDefined();
    expect(call![0] as number).toBeCloseTo(RING_CIRCUMFERENCE / 2, 5);
    expect(call![1]!.easing).toBe(easings.out);
  });

  it("renders the final 50% at first render with motion off, without a timing", async () => {
    const timing = jest.spyOn(Reanimated, "withTiming");
    await render(<HealthRing items={ANA} month="2026-11" today={TODAY} onPress={() => {}} />);
    expect(offsetShare()).toBeCloseTo(0.5, 5);
    expect(timing.mock.calls.filter(([, cfg]) => cfg?.duration === durations.ring)).toHaveLength(0);
  });
});
