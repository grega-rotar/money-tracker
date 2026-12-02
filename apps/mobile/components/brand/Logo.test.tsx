import { render, screen, within } from "@testing-library/react-native";
import { View } from "react-native";
import { Logo } from "./Logo";

/** The rendered svg inside the logo, as a host element. */
function svgOf() {
  const root = screen.getByTestId("app-logo", { includeHiddenElements: true });
  const svg = within(root).getByTestId("logo-svg", { includeHiddenElements: true });
  expect(svg.type).toBe("RNSVGSvgView");
  return svg;
}

const viewBox = (svg: ReturnType<typeof svgOf>) =>
  [svg.props.minX, svg.props.minY, svg.props.vbWidth, svg.props.vbHeight].join(" ");

describe("Logo", () => {
  it("full at size 32 uses the small (48) geometry with the background tile", async () => {
    await render(<Logo size={32} />);
    const svg = svgOf();
    expect(viewBox(svg)).toBe("0 0 48 48");
    expect(svg.props.width).toBe(32);
    expect(svg.props.height).toBe(32);
    const m = screen.getByTestId("logo-m");
    expect(m.props.d).toBe("M13.5 34 V16 L24 26.5 L34.5 16 V34");
    expect(m.props.stroke).toMatchObject({ type: 1 }); // a gradient brush, not a flat colour
    expect(screen.getByTestId("logo-bg")).toBeTruthy();
    expect(screen.getByTestId("logo-dot")).toBeTruthy();
  });

  it("full at size 72 uses the 1024 geometry with the gradient M", async () => {
    await render(<Logo size={72} />);
    const svg = svgOf();
    expect(viewBox(svg)).toBe("0 0 1024 1024");
    expect(svg.props.width).toBe(72);
    const m = screen.getByTestId("logo-m");
    expect(m.props.d).toBe("M290 720 V340 L512 560 L734 340 V720");
    expect(m.props.strokeWidth).toBe("112");
    expect(m.props.stroke).toMatchObject({ type: 1 });
    expect(screen.getByTestId("logo-bg")).toBeTruthy();
  });

  it("switches geometry at 48: 47 is small, 48 is full", async () => {
    await render(<Logo size={47} />);
    expect(viewBox(svgOf())).toBe("0 0 48 48");
    await render(<Logo size={48} />);
    expect(viewBox(svgOf())).toBe("0 0 1024 1024");
  });

  it.each([28, 72])("mark at size %d is the small geometry without the background rect", async (size) => {
    await render(<Logo size={size} variant="mark" />);
    expect(viewBox(svgOf())).toBe("0 0 48 48");
    expect(screen.getByTestId("logo-m").props.stroke).toMatchObject({ type: 1 });
    expect(screen.queryByTestId("logo-bg")).toBeNull();
  });

  it("defaults to size 64 full", async () => {
    await render(<Logo />);
    const svg = svgOf();
    expect(svg.props.width).toBe(64);
    expect(viewBox(svg)).toBe("0 0 1024 1024");
  });

  it("is an image labelled Money Tracker by default", async () => {
    await render(<Logo size={72} />);
    const logo = screen.getByLabelText("Money Tracker");
    expect(logo.props.testID).toBe("app-logo");
    expect(logo.props.accessibilityRole).toBe("image");
    expect(screen.getByRole("image", { name: "Money Tracker" })).toBeTruthy();
  });

  it("is hidden from assistive technology when decorative", async () => {
    await render(<Logo size={28} variant="mark" decorative />);
    const logo = screen.getByTestId("app-logo", { includeHiddenElements: true });
    expect(logo.props.accessible).toBe(false);
    expect(logo.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(logo.props.accessibilityLabel).toBeUndefined();
    expect(screen.queryByLabelText("Money Tracker")).toBeNull();
  });

  it("gives every instance its own gradient ids", async () => {
    await render(
      <View>
        <Logo size={32} />
        <Logo size={32} />
      </View>,
    );
    const refs = screen.getAllByTestId("logo-m").map((m) => m.props.stroke.brushRef as string);
    expect(refs).toHaveLength(2);
    expect(refs[0]).not.toBe(refs[1]);
    for (const ref of refs) expect(ref).toMatch(/^[A-Za-z0-9_-]+$/);
    const logos = screen.getAllByTestId("app-logo");
    expect(within(logos[0]).getByTestId("logo-m")).toBeTruthy();
  });
});
