import { render, screen, within } from "@testing-library/react-native";
import { palette } from "../../lib/theme";
import { StreakCoin } from "./StreakCoin";

const hidden = { includeHiddenElements: true } as const;
/** RNSVG's processed colour for a hex value. */
const brush = (hex: string) => ({ type: 0, payload: (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0 });
const coins = () => within(screen.getByTestId("streak-coin", hidden)).getAllByTestId(/^streak-coin-(bottom|middle|top)$/, hidden);

describe("StreakCoin", () => {
  it("is a stack of three coin ellipses (rx 7, ry 2.5 at y 13, 9.5, 6) in an 18 viewBox, decorative, no flame", async () => {
    await render(<StreakCoin variant="solid" />);
    const root = screen.getByTestId("streak-coin", hidden);
    expect(root.props.style).toMatchObject({ width: 18, height: 18 });
    expect(root.props.accessible).toBe(false);
    const svg = screen.getByTestId("streak-coin-svg", hidden);
    expect([svg.props.minX, svg.props.minY, svg.props.vbWidth, svg.props.vbHeight].join(" ")).toBe("0 0 18 18");
    const c = coins();
    expect(c.map((e) => [e.props.rx, e.props.ry, e.props.cy])).toEqual([
      ["7", "2.5", "13"],
      ["7", "2.5", "9.5"],
      ["7", "2.5", "6"],
    ]);
    expect(screen.getAllByTestId("streak-coin-slot", hidden)).toHaveLength(1);
    expect(screen.queryByText(/flame/i)).toBeNull();
  });

  it("solid fills onGold", async () => {
    await render(<StreakCoin variant="solid" />);
    for (const coin of coins()) expect(coin.props.fill).toEqual(brush(palette.light.onGold));
  });

  it("outline strokes goldText 1.5 with no fill", async () => {
    await render(<StreakCoin variant="outline" />);
    for (const coin of coins()) {
      expect(coin.props.stroke).toEqual(brush(palette.light.goldText));
      expect(coin.props.strokeWidth).toBe("1.5");
      expect(coin.props.fill).toBeNull();
    }
  });

  it("exposes its variant for callers and tests", async () => {
    await render(<StreakCoin variant="outline" />);
    expect(screen.getByTestId("streak-coin", hidden).props.dataSet).toEqual({ variant: "outline" });
  });
});
