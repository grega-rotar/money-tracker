import { act, render, screen, within } from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride } from "../../lib/motion";
import { AiMark } from "./AiMark";

const hidden = { includeHiddenElements: true } as const;
const root = () => screen.getByTestId("ai-mark", hidden);

type Host = { type: unknown; props: Record<string, unknown>; children: (Host | string)[] };
/** First host element of `type` under `node` (depth-first). */
function findHost(node: Host, type: string): Host | undefined {
  if (node.type === type) return node;
  for (const ch of node.children) {
    if (typeof ch === "string") continue;
    const hit = findHost(ch, type);
    if (hit) return hit;
  }
  return undefined;
}
const inside = (id: string) => within(root()).queryAllByTestId(id, hidden);

/** RNSVG's processed colour for a hex fill (0xAARRGGBB as a signed int payload). */
const brush = (hex: string) => ({ type: 0, payload: (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0 });

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("AiMark", () => {
  it.each([
    ["idle", "image", "AI"],
    ["thinking", "progressbar", "Thinking"],
    ["done", "image", "Done"],
  ] as const)("%s, not decorative: role %s, label %s, and its state marker", async (state, role, label) => {
    await render(<AiMark state={state} />);
    const r = root();
    expect(r.props.accessible).toBe(true);
    expect(r.props.accessibilityRole).toBe(role);
    expect(r.props.accessibilityLabel).toBe(label);
    expect(inside(`ai-mark-${state}`)).toHaveLength(1);
    for (const other of ["idle", "thinking", "done"].filter((s) => s !== state)) expect(inside(`ai-mark-${other}`)).toHaveLength(0);
  });

  it("decorative: hidden from assistive tech, no role or label", async () => {
    await render(<AiMark decorative />);
    const r = root();
    expect(r.props.accessible).toBe(false);
    expect(r.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(r.props.accessibilityRole).toBeUndefined();
    expect(r.props.accessibilityLabel).toBeUndefined();
    expect(screen.queryAllByLabelText("AI")).toHaveLength(0);
  });

  it("defaults to size 20, idle, viewBox 0 0 48 48", async () => {
    await render(<AiMark />);
    expect(inside("ai-mark-idle")).toHaveLength(1);
    const svg = findHost(root() as unknown as Host, "RNSVGSvgView")!;
    expect(svg.props.width).toBe(20);
    expect([svg.props.minX, svg.props.minY, svg.props.vbWidth, svg.props.vbHeight].join(" ")).toBe("0 0 48 48");
  });

  it("size 14 uses the small geometry: no antenna or lip, 2 larger eyes", async () => {
    await render(<AiMark size={14} />);
    expect(inside("ai-mark-antenna")).toHaveLength(0);
    expect(inside("ai-mark-antenna-ball")).toHaveLength(0);
    expect(inside("ai-mark-lip")).toHaveLength(0);
    const eyes = inside("ai-mark-eye");
    expect(eyes).toHaveLength(2);
    expect(eyes.map((e) => [e.props.x, e.props.width, e.props.height])).toEqual([
      [14, "7", "12"],
      [27, "7", "12"],
    ]);
    expect(inside("ai-mark-head")[0].props).toMatchObject({ x: "3", y: "7", width: "42", height: "34" });
    expect(inside("ai-mark-visor")[0].props).toMatchObject({ x: "8", y: "14", width: "32", height: "20" });
  });

  it("size 28 uses the regular geometry: antenna, ball, lip, head, visor and 2 eyes", async () => {
    await render(<AiMark size={28} />);
    for (const id of ["ai-mark-antenna", "ai-mark-antenna-ball", "ai-mark-lip", "ai-mark-head", "ai-mark-visor"]) {
      expect(inside(id)).toHaveLength(1);
    }
    expect(inside("ai-mark-eye")).toHaveLength(2);
    expect(inside("ai-mark-head")[0].props).toMatchObject({ x: "6", y: "9", width: "36", height: "28", rx: "12" });
    expect(inside("ai-mark-head")[0].props.fill).toMatchObject({ type: 1 }); // gradient brush
    expect(inside("ai-mark-lip")[0].props.fill).toEqual(brush("#3A1FD1"));
    expect(inside("ai-mark-visor")[0].props.fill).toEqual(brush("#1B1F3B"));
    expect(inside("ai-mark-antenna-ball")[0].props.fill).toEqual(brush("#FFC21A"));
  });

  it("18 is small and 19 is regular", async () => {
    await render(<AiMark size={18} />);
    expect(inside("ai-mark-antenna")).toHaveLength(0);
    await render(<AiMark size={19} />);
    expect(inside("ai-mark-antenna")).toHaveLength(1);
  });

  it("thinking with motion on repeats the eye slide (900), antenna pulse (1000) and head bob (600)", async () => {
    type Anim = { duration: number };
    const timing = jest.spyOn(Reanimated, "withTiming").mockImplementation(((_to: number, cfg?: { duration?: number }) => ({ duration: cfg?.duration ?? 0 })) as never);
    jest.spyOn(Reanimated, "withSequence").mockImplementation(((...a: Anim[]) => ({ duration: a.reduce((s, x) => s + x.duration, 0) })) as never);
    const repeat = jest.spyOn(Reanimated, "withRepeat").mockImplementation(((a: Anim) => a) as never);
    await render(
      <MotionOverride value={true}>
        <AiMark size={28} state="thinking" />
      </MotionOverride>,
    );
    expect(timing).toHaveBeenCalled();
    expect(repeat).toHaveBeenCalledTimes(3);
    const cycles = repeat.mock.calls.map((call) => (call[0] as unknown as Anim).duration).sort((a, b) => a - b);
    expect(cycles).toEqual([600, 900, 1000]);
    expect(repeat.mock.calls.map((call) => call[1])).toEqual([-1, -1, -1]);
  });

  it("thinking at size 14 with motion on animates only the eye slide", async () => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    await render(
      <MotionOverride value={true}>
        <AiMark size={14} state="thinking" />
      </MotionOverride>,
    );
    expect(repeat).toHaveBeenCalledTimes(1);
  });

  it("thinking with motion off is static: no withRepeat, eyes at x 16 and 27", async () => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    await render(<AiMark size={28} state="thinking" />);
    expect(repeat).not.toHaveBeenCalled();
    expect(inside("ai-mark-eye").map((e) => e.props.x)).toEqual([16, 27]);
  });

  it("idle blinks only at size ≥ 28 with motion on", async () => {
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    await render(
      <MotionOverride value={true}>
        <AiMark size={22} />
      </MotionOverride>,
    );
    expect(repeat).not.toHaveBeenCalled();
    await render(
      <MotionOverride value={true}>
        <AiMark size={28} />
      </MotionOverride>,
    );
    expect(repeat).toHaveBeenCalledTimes(1);
  });

  it("done with motion on calls onDoneSettled once after 1200 + 220 ms", async () => {
    jest.useFakeTimers();
    const settled = jest.fn();
    await render(
      <MotionOverride value={true}>
        <AiMark size={28} state="done" onDoneSettled={settled} />
      </MotionOverride>,
    );
    expect(inside("ai-mark-check")).toHaveLength(1);
    expect(inside("ai-mark-antenna-ball")[0].props.fill).toEqual(brush("#34E0A1"));
    await act(async () => {
      jest.advanceTimersByTime(1419);
    });
    expect(settled).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(settled).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(settled).toHaveBeenCalledTimes(1);
    // Back to idle visuals: eyes, gold ball, no happy eyes.
    expect(inside("ai-mark-check")).toHaveLength(0);
    expect(inside("ai-mark-eye")).toHaveLength(2);
    expect(inside("ai-mark-antenna-ball")[0].props.fill).toEqual(brush("#FFC21A"));
  });

  it("done with motion off shows the happy eyes at once and settles after 0 ms", async () => {
    jest.useFakeTimers();
    const settled = jest.fn();
    await render(<AiMark size={28} state="done" onDoneSettled={settled} />);
    expect(inside("ai-mark-check")).toHaveLength(1);
    expect(inside("ai-mark-eye")).toHaveLength(0);
    expect(inside("ai-mark-antenna-ball")[0].props.fill).toEqual(brush("#34E0A1"));
    expect(settled).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("gives each instance its own gradient id", async () => {
    await render(
      <>
        <AiMark />
        <AiMark />
      </>,
    );
    const ids = screen
      .getAllByTestId("ai-mark", hidden)
      .map((r) => findHost(r as unknown as Host, "RNSVGLinearGradient")!.props.name as string);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});
