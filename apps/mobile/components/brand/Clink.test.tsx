import { render, screen } from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride, springs } from "../../lib/motion";
import * as theme from "../../lib/theme";
import { Clink, type ClinkMood } from "./Clink";

jest.mock("../../lib/theme", () => {
  const actual = jest.requireActual("../../lib/theme");
  return { ...actual, useScheme: jest.fn(actual.useScheme) };
});

const hidden = { includeHiddenElements: true } as const;
const K = "#111418";
/** RNSVG's processed colour for a hex (0xAARRGGBB as an unsigned payload). */
const brush = (hex: string) => ({ type: 0, payload: (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0 });
/** RNSVG's gradient stop colour (signed 32-bit ARGB). */
const stopColor = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) | 0;

type Host = { type: unknown; props: Record<string, any>; children: (Host | string)[] | null };
/** Host elements of `type` under `node` (depth-first). */
function findHosts(node: Host, type: string, out: Host[] = []): Host[] {
  if (node.type === type) out.push(node);
  for (const ch of node.children ?? []) if (typeof ch !== "string") findHosts(ch, type, out);
  return out;
}
const host = (mood: ClinkMood) => screen.getByTestId(`clink-${mood}`, hidden) as unknown as Host;

const MOODS: ClinkMood[] = ["idle", "cheer", "sleepy", "oops", "worried"];
const MARKERS: Record<ClinkMood, string> = {
  idle: "clink-mouth-smile",
  cheer: "clink-eyes-arc",
  sleepy: "clink-eyes-line",
  oops: "clink-eyes-x",
  worried: "clink-brows",
};
const FEATURE_IDS = ["clink-eye", "clink-feature", "clink-mouth", "clink-mouth-smile", "clink-z"];

afterEach(() => {
  jest.restoreAllMocks();
  (theme.useScheme as jest.Mock).mockImplementation(jest.requireActual("../../lib/theme").useScheme);
});

describe("Clink", () => {
  it.each(MOODS)("%s: testID clink-{mood}, decorative, default size 160, and its distinguishing element", async (mood) => {
    await render(<Clink mood={mood} />);
    const root = screen.getByTestId(`clink-${mood}`, hidden);
    expect(root.props.accessible).toBe(false);
    expect(root.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(root.props.accessibilityLabel).toBeUndefined();
    expect(root.props.style).toEqual(expect.arrayContaining([{ width: 160, height: 160 }]));
    expect(screen.queryAllByTestId(MARKERS[mood], hidden)).toHaveLength(1);
    for (const other of MOODS.filter((m) => m !== mood)) {
      expect(screen.queryAllByTestId(`clink-${other}`, hidden)).toHaveLength(0);
      expect(screen.queryAllByTestId(MARKERS[other], hidden)).toHaveLength(0);
    }
    expect(screen.queryAllByTestId("clink-body", hidden)).toHaveLength(1);
  });

  it("takes a size and draws the 240 viewBox", async () => {
    await render(<Clink mood="oops" size={96} />);
    const svg = findHosts(host("oops"), "RNSVGSvgView")[0]!;
    expect(svg.props.width).toBe(96);
    expect([svg.props.minX, svg.props.minY, svg.props.vbWidth, svg.props.vbHeight].join(" ")).toBe("0 0 240 240");
  });

  it.each(["light", "dark"] as const)("ink in %s: every feature stroke and fill is clinkInk; the body has no stroke and a #FFE27A-first gradient", async (scheme) => {
    (theme.useScheme as jest.Mock).mockReturnValue(scheme);
    for (const mood of MOODS) {
      const r = await render(<Clink mood={mood} />);
      const features = FEATURE_IDS.flatMap((id) => screen.queryAllByTestId(id, hidden));
      expect(features.length).toBeGreaterThan(0);
      for (const f of features) {
        const paints = [f.props.stroke, f.props.fill].filter((p) => p != null);
        expect(paints.length).toBeGreaterThan(0);
        for (const p of paints) expect(p).toEqual(brush(K));
      }
      if (mood === "sleepy") expect(screen.getByTestId("clink-z", hidden).props.fill).toEqual(brush(K));
      const body = screen.getByTestId("clink-body", hidden);
      expect(body.props.stroke).toBeUndefined();
      expect(body.props.fill).toMatchObject({ type: 1 });
      const ref = body.props.fill.brushRef as string;
      const grad = findHosts(host(mood), "RNSVGRadialGradient").find((n) => n.props.name === ref)!;
      expect(grad.props.gradient.slice(0, 2)).toEqual([0, stopColor("#FFE27A")]);
      expect(grad.props.gradient).toEqual([0, stopColor("#FFE27A"), 0.6, stopColor("#FFC21A"), 1, stopColor("#F0A500")]);
      // Ground shadow only in light.
      expect(screen.queryAllByTestId("clink-shadow", hidden)).toHaveLength(scheme === "light" ? 1 : 0);
      await r.unmount();
    }
  });

  it("with motion off, no mood calls withRepeat", async () => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    for (const mood of MOODS) await (await render(<Clink mood={mood} />)).unmount();
    expect(repeat).not.toHaveBeenCalled();
  });

  type Anim = { duration: number };
  const timed = () => {
    jest.spyOn(Reanimated, "withTiming").mockImplementation(((_to: number, cfg?: { duration?: number }) => ({ duration: cfg?.duration ?? 0 })) as never);
    return jest.spyOn(Reanimated, "withRepeat").mockImplementation(((a: Anim) => a) as never);
  };

  it("idle with motion: withRepeat for the 2400 ms breathe", async () => {
    const repeat = timed();
    await render(
      <MotionOverride value>
        <Clink mood="idle" />
      </MotionOverride>,
    );
    expect(repeat.mock.calls.map((c) => (c[0] as unknown as Anim).duration)).toContain(2400);
  });

  it("sleepy with motion: withRepeat for the 1800 ms z rise", async () => {
    const repeat = timed();
    await render(
      <MotionOverride value>
        <Clink mood="sleepy" />
      </MotionOverride>,
    );
    expect(repeat).toHaveBeenCalledTimes(1);
    expect((repeat.mock.calls[0]![0] as unknown as Anim).duration).toBe(1800);
  });

  it("cheer with motion: withSpring with springs.bounce once, no withRepeat", async () => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    const spring = jest.spyOn(Reanimated, "withSpring");
    await render(
      <MotionOverride value>
        <Clink mood="cheer" />
      </MotionOverride>,
    );
    expect(spring.mock.calls.filter((c) => c[1] === springs.bounce)).toHaveLength(1);
    expect(repeat).not.toHaveBeenCalled();
  });

  it.each(["oops", "worried"] as const)("%s with motion animates once: no withRepeat", async (mood) => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    const seq = jest.spyOn(Reanimated, "withSequence");
    await render(
      <MotionOverride value>
        <Clink mood={mood} />
      </MotionOverride>,
    );
    expect(repeat).not.toHaveBeenCalled();
    expect(seq).toHaveBeenCalled();
  });
});
