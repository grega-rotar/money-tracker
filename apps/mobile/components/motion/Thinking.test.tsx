import { render, screen, within } from "@testing-library/react-native";
import { Thinking } from "./Thinking";

const hidden = { includeHiddenElements: true } as const;

describe("Thinking", () => {
  it("defaults to the ai variant: a decorative thinking AiMark inside the labelled progressbar", async () => {
    await render(<Thinking label="Reading your file…" />);
    const bar = screen.getByRole("progressbar", { name: "Reading your file…" });
    const mark = within(bar).getByTestId("ai-mark", hidden);
    expect(within(mark).getByTestId("ai-mark-thinking", hidden)).toBeTruthy();
    expect(mark.props.accessible).toBe(false);
    expect(mark.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.getByText("Reading your file…")).toBeTruthy();
    // Only the wrapper announces.
    expect(screen.queryAllByRole("progressbar")).toHaveLength(1);
  });

  it("without a label the wrapper says Working and the mark carries Thinking", async () => {
    await render(<Thinking />);
    expect(screen.getByRole("progressbar", { name: "Working" })).toBeTruthy();
    const mark = screen.getByTestId("ai-mark");
    expect(mark.props.accessible).toBe(true);
    expect(mark.props.accessibilityRole).toBe("progressbar");
    expect(mark.props.accessibilityLabel).toBe("Thinking");
    expect(within(mark).getByTestId("ai-mark-thinking", hidden)).toBeTruthy();
  });

  it("the ai mark uses the given size (default 56)", async () => {
    await render(<Thinking label="x" />);
    expect(screen.getByTestId("ai-mark", hidden).props.style).toMatchObject({ width: 56, height: 56 });
    await render(<Thinking size={40} label="x" />);
    expect(screen.getByTestId("ai-mark", hidden).props.style).toMatchObject({ width: 40, height: 40 });
  });

  it("dots renders typing dots and no AiMark", async () => {
    await render(<Thinking variant="dots" label="Thinking" />);
    expect(screen.getByRole("progressbar", { name: "Thinking" })).toBeTruthy();
    expect(screen.queryByTestId("ai-mark", hidden)).toBeNull();
  });
});
