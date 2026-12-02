import Ionicons from "@expo/vector-icons/Ionicons";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { PixelRatio, StyleSheet, Text } from "react-native";
import { AnimatedAmount } from "./AnimatedAmount";
import { BalanceHeader, spendDelta } from "./BalanceHeader";
import { CategoryGrid } from "./CategoryGrid";
import { ProgressBar } from "./ProgressBar";
import { categoryIcon } from "../lib/category-style";
import { palette } from "../lib/theme";
import { BADGE_TONES, Badge, toneColors, type BadgeTone } from "./Badge";
import { Fab } from "./Fab";
import { Pill } from "./Pill";
import { Button, Card, IconButton, TextField, ThemedSwitch, type ButtonVariant } from "./ui";
import { QuickAction } from "../app/(tabs)/index";
import { SettingRow } from "../app/(tabs)/settings";
import { AiMark } from "./brand/AiMark";
import { EmptyState } from "./States";
import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { useEffect } from "react";
import { HealthRing } from "./home/HealthRing";
import { StreakChip } from "./home/StreakChip";
import { useToast } from "./Toast";
import { mockFetch } from "../test/mock-fetch";
import { renderWithClient } from "../test/render";

const CATEGORIES = [
  { id: "c1", name: "Groceries", icon: "cart", color: "#008a17" },
  { id: "c2", name: "Eating out", icon: "restaurant", color: "#f47230" },
  { id: "c3", name: "Other", icon: "ellipsis", color: "#757575" },
];

describe("AnimatedAmount", () => {
  it("renders the final value at once when motion is off (always under Jest)", async () => {
    await render(<AnimatedAmount value={120030} currency="EUR" />);
    expect(screen.getByText("€1,200.30")).toBeOnTheScreen();
  });

  it("joins into its parent Text so the whole line stays one text node", async () => {
    await render(
      <Text>
        Spent <AnimatedAmount value={120030} currency="EUR" />
      </Text>,
    );
    expect(screen.getByText("Spent €1,200.30")).toBeOnTheScreen();
  });
});

describe("BalanceHeader", () => {
  it("renders the hero as one text node and a delta chip against last month", async () => {
    const trend = [
      { month: "2026-10", spent: 106030 },
      { month: "2026-11", spent: 120030 },
    ];
    await render(
      <BalanceHeader overline="This month" label="Spent" value={120030} currency="EUR" delta={spendDelta(trend, "2026-11", "EUR")} />,
    );
    expect(screen.getByText("Spent €1,200.30")).toBeOnTheScreen();
    expect(screen.getByText("€140.00 more than October")).toBeOnTheScreen();
  });

  it("shows no delta when the month spent the same", () => {
    expect(spendDelta([{ month: "2026-10", spent: 5 }, { month: "2026-11", spent: 5 }], "2026-11", "EUR")).toBeNull();
  });
});

describe("CategoryGrid", () => {
  it("exposes each category as a radio and picks in one tap", async () => {
    const onChange = jest.fn();
    await render(<CategoryGrid categories={CATEGORIES} value="c1" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Groceries" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Eating out" })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Eating out" }));
    expect(onChange).toHaveBeenCalledWith("c2");
  });

  it("shows 11 tiles plus More when there are more than 12 categories", async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}`, icon: "cart", color: "#008a17" }));
    await render(<CategoryGrid categories={many} value={null} onChange={jest.fn()} />);
    expect(screen.getAllByRole("radio")).toHaveLength(11);
    expect(screen.getByRole("button", { name: "More" })).toBeOnTheScreen();
  });
});

describe("ProgressBar", () => {
  it("keeps a static percentage width on the fill, capped at 100%", async () => {
    const view = await render(<ProgressBar percent={74} label="Transport 74%" fillTestID="fill" />);
    expect(StyleSheet.flatten(screen.getByTestId("fill").props.style).width).toBe("74%");
    await view.rerender(<ProgressBar percent={127} status="over" label="Eating out 127%" fillTestID="fill" />);
    expect(StyleSheet.flatten(screen.getByTestId("fill").props.style).width).toBe("100%");
  });
});

describe("categoryIcon", () => {
  it("maps names that Ionicons lacks", () => {
    expect(categoryIcon("ellipsis")).toBe("ellipsis-horizontal");
    expect(categoryIcon("tag")).toBe("pricetag");
    expect(categoryIcon("cart")).toBe("cart");
    expect(categoryIcon("no-such-icon")).toBe("pricetag");
  });
});

const L = palette.light;
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};

beforeEach(() => jest.clearAllMocks());

describe("Button (PRD §8.6)", () => {
  // variant → face, lip (null = no lip), from the §8.6 Button table.
  const TABLE: [ButtonVariant, string, string | null][] = [
    ["primary", L.primary, L.primaryLip],
    ["secondary", L.surface, L.outline],
    ["success", L.mint, L.mintLip],
    ["gold", L.gold, L.goldLip],
    ["danger", L.surface, L.dangerOutline],
    ["dangerSolid", L.dangerSolid, L.dangerLip],
    ["ghost", "transparent", null],
  ];

  it.each(TABLE)("%s: face %s on lip %s, lip depth 4 (lg/md) and 3 (sm)", async (variant, face, lipColor) => {
    for (const [size, depth] of [["lg", 4], ["md", 4], ["sm", 3]] as const) {
      await render(<Button testID="b" title="Go" variant={variant} size={size} onPress={jest.fn()} />);
      expect(flat("b-face").backgroundColor).toBe(face);
      if (lipColor) {
        expect(flat("b").backgroundColor).toBe(lipColor);
        expect(flat("b").paddingBottom).toBe(depth);
      } else {
        expect(flat("b").backgroundColor).toBe("transparent");
      }
    }
  });

  it("gives secondary a 2 px outline border and danger a 2 px dangerOutline border", async () => {
    await render(<Button testID="b" title="Go" variant="secondary" onPress={jest.fn()} />);
    expect(flat("b-face")).toMatchObject({ borderWidth: 2, borderColor: L.outline });
    await render(<Button testID="b" title="Go" variant="danger" onPress={jest.fn()} />);
    expect(flat("b-face")).toMatchObject({ borderWidth: 2, borderColor: L.dangerOutline });
  });

  it("is 56 tall in total by default (face 52 + lip 4), 48 for md and 39 for sm", async () => {
    for (const [size, face, depth] of [[undefined, 52, 4], ["md", 44, 4], ["sm", 36, 3]] as const) {
      await render(<Button testID="b" title="Go" size={size} onPress={jest.fn()} />);
      expect(flat("b-face").minHeight! + flat("b").paddingBottom).toBe(size === "sm" ? 39 : size === "md" ? 48 : 56);
      expect(flat("b-face").minHeight).toBe(face);
      expect(flat("b").paddingBottom).toBe(depth);
    }
  });

  it("moves the face down by the lip depth while pressed and hides the lip", async () => {
    await render(<Button testID="b" title="Go" onPress={jest.fn()} />);
    await fireEvent(screen.getByTestId("b"), "pressIn");
    expect(flat("b-face").transform).toEqual([{ translateY: 4 }]);
    expect(flat("b").backgroundColor).toBe("transparent");
    await fireEvent(screen.getByTestId("b"), "pressOut");
    expect(flat("b-face").transform).toEqual([{ translateY: 0 }]);
    expect(flat("b").backgroundColor).toBe(L.primaryLip);
  });

  it("plays a selection haptic on press-in", async () => {
    await render(<Button testID="b" title="Go" onPress={jest.fn()} />);
    await fireEvent(screen.getByTestId("b"), "pressIn");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("plays a medium impact, not a selection, for dangerSolid", async () => {
    await render(<Button testID="b" title="Delete" variant="dangerSolid" onPress={jest.fn()} />);
    await fireEvent(screen.getByTestId("b"), "pressIn");
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it("when disabled: no haptic, no onPress, surface3 face, disabledText label and no lip", async () => {
    const onPress = jest.fn();
    await render(<Button testID="b" title="Go" disabled onPress={onPress} />);
    await fireEvent(screen.getByTestId("b"), "pressIn");
    await fireEvent.press(screen.getByTestId("b"));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    expect(flat("b-face").backgroundColor).toBe("#ECE8F8");
    expect(StyleSheet.flatten(screen.getByText("Go").props.style).color).toBe("#8F89B8");
    expect(flat("b").backgroundColor).toBe("transparent");
  });

  it("loading: busy, title hidden, three dots, width held from the title's layout", async () => {
    const view = await render(<Button testID="b" title="Save budget" onPress={jest.fn()} />);
    await fireEvent(screen.getByTestId("b-face"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 180, height: 52 } } });
    await view.rerender(<Button testID="b" title="Save budget" loading onPress={jest.fn()} />);
    expect(screen.getByTestId("b")).toBeBusy();
    expect(screen.queryByText("Save budget")).toBeNull();
    expect(screen.getByTestId("button-loading-dots").children).toHaveLength(3);
    expect(flat("b-face").minWidth).toBe(180);
  });

  it("keeps sm buttons at a 48 hit target with hitSlop {top:5, bottom:5}", async () => {
    await render(<Button testID="b" title="Go" size="sm" onPress={jest.fn()} />);
    expect(screen.getByTestId("b").props.hitSlop).toEqual({ top: 5, bottom: 5 });
  });
});

describe("IconButton and Fab", () => {
  it("IconButton is a 48 face, radius 14, on a 3 dp lip, with a selection haptic", async () => {
    const onPress = jest.fn();
    await render(<IconButton testID="ib" icon="refresh" accessibilityLabel="Refresh" onPress={onPress} />);
    expect(flat("ib-face")).toMatchObject({ width: 48, minHeight: 48, borderRadius: 14, backgroundColor: L.surface2 });
    expect(flat("ib")).toMatchObject({ paddingBottom: 3, backgroundColor: L.outline, borderRadius: 14 });
    await fireEvent(screen.getByRole("button", { name: "Refresh" }), "pressIn");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("IconButton disabled: 40% opacity and no haptic", async () => {
    await render(<IconButton testID="ib" icon="refresh" accessibilityLabel="Refresh" onPress={jest.fn()} disabled />);
    expect(flat("ib").opacity).toBe(0.4);
    await fireEvent(screen.getByTestId("ib"), "pressIn");
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it("Fab is a 64 Grape face, radius 22, lip 5, with a 28 onPrimary add icon and a selection haptic", async () => {
    await render(<Fab accessibilityLabel="Add transaction" onPress={jest.fn()} />);
    const fab = screen.getByRole("button", { name: "Add transaction" });
    expect(flat("fab-face")).toMatchObject({ width: 64, minHeight: 64, borderRadius: 22, backgroundColor: "#5B3DF5" });
    expect(flat("fab")).toMatchObject({ paddingBottom: 5, backgroundColor: L.primaryLip });
    const icon = screen.getByTestId("fab-icon");
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ fontSize: 28, color: L.onPrimary });
    await fireEvent(fab, "pressIn");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });
});

describe("Card", () => {
  const SHADOW_KEYS = ["shadowColor", "shadowOffset", "shadowOpacity", "shadowRadius", "elevation", "boxShadow"];

  it("static: 2 px outline border, radius 20, no shadow", async () => {
    await render(<Card testID="card"><Text>Hi</Text></Card>);
    const style = flat("card");
    expect(style).toMatchObject({ borderWidth: 2, borderColor: L.outline, borderRadius: 20, padding: 20 });
    for (const key of SHADOW_KEYS) expect(style).not.toHaveProperty(key);
  });

  it("pressable: the same face on a 4 dp outline lip, no shadow", async () => {
    await render(<Card testID="card" onPress={jest.fn()} accessibilityLabel="Open"><Text>Hi</Text></Card>);
    expect(flat("card-face")).toMatchObject({ borderWidth: 2, borderColor: L.outline, borderRadius: 20 });
    expect(flat("card")).toMatchObject({ paddingBottom: 4, backgroundColor: L.outline });
    for (const key of SHADOW_KEYS) {
      expect(flat("card-face")).not.toHaveProperty(key);
      expect(flat("card")).not.toHaveProperty(key);
    }
  });
});

describe("Pill", () => {
  it("selected: Grape face, white label, primaryLip lip 3", async () => {
    await render(<Pill testID="p" label="Cash" selected onPress={jest.fn()} />);
    expect(flat("p-face")).toMatchObject({ backgroundColor: "#5B3DF5", minHeight: 40 });
    expect(StyleSheet.flatten(screen.getByText("Cash").props.style).color).toBe("#FFFFFF");
    expect(flat("p")).toMatchObject({ backgroundColor: "#3F25C7", paddingBottom: 3 });
    expect(screen.getByRole("radio", { name: "Cash" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Cash" })).toBeSelected();
  });

  it("unselected: white face, 2 px outlineStrong border, text label, hitSlop 4 top and bottom", async () => {
    await render(<Pill testID="p" label="Cash" selected={false} onPress={jest.fn()} />);
    expect(flat("p-face")).toMatchObject({ backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#8F89B8", minHeight: 40 });
    expect(StyleSheet.flatten(screen.getByText("Cash").props.style).color).toBe("#111418");
    expect(screen.getByTestId("p").props.hitSlop).toEqual({ top: 4, bottom: 4 });
    expect(screen.getByRole("radio", { name: "Cash" })).not.toBeChecked();
  });

  it("keeps role button with selected state, and plays a selection haptic on press-in", async () => {
    await render(<Pill label="All" role="button" selected onPress={jest.fn()} />);
    const pill = screen.getByRole("button", { name: "All" });
    expect(pill).toBeSelected();
    await fireEvent(pill, "pressIn");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });
});

describe("TextField", () => {
  it("has a 2 px outlineStrong border, turns Grape with a focus ring on focus", async () => {
    await render(<TextField label="Amount" value="" onChangeText={jest.fn()} />);
    expect(flat("field-box")).toMatchObject({ borderWidth: 2, borderColor: "#8F89B8", minHeight: 52 });
    expect(screen.queryByTestId("field-focus-ring")).toBeNull();
    await fireEvent(screen.getByLabelText("Amount"), "focus");
    expect(flat("field-box").borderColor).toBe("#5B3DF5");
    expect(screen.getByTestId("field-focus-ring")).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText("Amount"), "blur");
    expect(screen.queryByTestId("field-focus-ring")).toBeNull();
  });

  it("shows an error with a danger border and an alert", async () => {
    await render(<TextField label="Amount" value="" onChangeText={jest.fn()} error="Enter an amount" />);
    expect(flat("field-box").borderColor).toBe("#C62828");
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter an amount");
  });

  it("amount variant: minHeight 80 and Nunito Black 44", async () => {
    await render(<TextField label="Amount" variant="amount" value="" onChangeText={jest.fn()} />);
    expect(flat("field-box").minHeight).toBe(80);
    expect(StyleSheet.flatten(screen.getByLabelText("Amount").props.style)).toMatchObject({ fontFamily: "Nunito_900Black", fontSize: 44 });
  });
});

describe("Badge", () => {
  // tone → light [fg, bg] (§8.6 Badge table).
  const LIGHT: Record<BadgeTone, [string, string]> = {
    neutral: [L.muted, L.surface2],
    income: [L.incomeText, L.incomeSoft],
    warning: [L.warning, L.warningSoft],
    danger: [L.danger, L.dangerSoft],
    ai: [L.ai, L.aiSoft],
    primary: [L.primaryLip, L.primarySoft],
    gold: [L.onGold, L.gold],
  };
  const D = palette.dark;
  const DARK: Record<BadgeTone, [string, string]> = {
    neutral: [D.muted, D.surface2],
    income: [D.income, D.incomeSoft],
    warning: [D.warning, D.warningSoft],
    danger: [D.danger, D.dangerSoft],
    ai: [D.ai, D.aiSoft],
    primary: [D.primaryText, D.primarySoft],
    gold: [D.onGold, D.gold],
  };

  it("lists the seven tones", () => {
    expect(BADGE_TONES).toEqual(["neutral", "income", "warning", "danger", "ai", "primary", "gold"]);
  });

  it.each(BADGE_TONES)("%s renders its fg/bg at minHeight 24, radius 8, ExtraBold 12 uppercase", async (tone) => {
    expect(toneColors(tone, L)).toEqual({ fg: LIGHT[tone][0], bg: LIGHT[tone][1] });
    expect(toneColors(tone, D)).toEqual({ fg: DARK[tone][0], bg: DARK[tone][1] });
    await render(<Badge testID="badge" label="Over" tone={tone} />);
    expect(flat("badge")).toMatchObject({ backgroundColor: LIGHT[tone][1], minHeight: 24, borderRadius: 8, paddingHorizontal: 8 });
    expect(StyleSheet.flatten(screen.getByText("Over").props.style)).toMatchObject({
      color: LIGHT[tone][0],
      fontFamily: "Nunito_800ExtraBold",
      fontSize: 12,
      textTransform: "uppercase",
    });
  });
});

describe("Large text", () => {
  beforeEach(() => jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2));
  afterEach(() => jest.restoreAllMocks());

  it.each(["lg", "md", "sm"] as const)("Button %s uses minHeight, never height, and caps the label at 1.6x", async (size) => {
    await render(<Button testID="b" title="Go" size={size} onPress={jest.fn()} />);
    expect(flat("b-face")).not.toHaveProperty("height");
    expect(flat("b-face").minHeight).toBeGreaterThan(0);
    expect(screen.getByText("Go").props.maxFontSizeMultiplier).toBe(1.6);
  });

  it("Pill uses minHeight, never height, and caps the label at 1.6x", async () => {
    await render(<Pill testID="p" label="Cash" selected={false} onPress={jest.fn()} />);
    expect(flat("p-face")).not.toHaveProperty("height");
    expect(flat("p-face").minHeight).toBe(40);
    expect(screen.getByText("Cash").props.maxFontSizeMultiplier).toBe(1.6);
  });

  it("Badge caps its label at 1.2x", async () => {
    await render(<Badge label="Over" />);
    expect(screen.getByText("Over").props.maxFontSizeMultiplier).toBe(1.2);
  });
});

describe("ThemedSwitch", () => {
  // iOS host props: onTintColor = trackColor.true, tintColor = trackColor.false,
  // thumbTintColor = thumbColor, style.backgroundColor = ios_backgroundColor.
  it("uses primary on, outlineStrong off, a surface thumb and outlineStrong iOS background", async () => {
    await render(<ThemedSwitch accessibilityLabel="Haptics" value onValueChange={jest.fn()} />);
    const sw = screen.getByRole("switch", { name: "Haptics" });
    expect(sw.props.onTintColor).toBe(L.primary);
    expect(sw.props.tintColor).toBe(L.outlineStrong);
    expect(sw.props.thumbTintColor).toBe(L.surface);
    expect(StyleSheet.flatten(sw.props.style).backgroundColor).toBe(L.outlineStrong);
    expect(sw).toBeChecked();
  });

  it("is 40% opaque when disabled", async () => {
    await render(<ThemedSwitch accessibilityLabel="Haptics" value={false} disabled onValueChange={jest.fn()} />);
    expect(StyleSheet.flatten(screen.getByRole("switch", { name: "Haptics" }).props.style).opacity).toBe(0.4);
  });
});

describe("art slots (UI-004)", () => {
  const hidden = { includeHiddenElements: true } as const;
  type Host = { type: unknown; props: Record<string, unknown>; children: (Host | string)[] };
  /** Rendered Ionicons: host Text nodes in the `ionicons` font, with their glyph. */
  const ionicons = (node: Host = screen.root as unknown as Host): string[] => {
    const own =
      node.type === "Text" && /ionicons/i.test(String(StyleSheet.flatten(node.props.style as never)?.fontFamily ?? ""))
        ? [node.children.join("")]
        : [];
    return own.concat(...node.children.filter((c): c is Host => typeof c !== "string").map((c) => ionicons(c)));
  };
  const noIonicon = () => expect(ionicons()).toHaveLength(0);

  it("IconButton renders art in the icon slot instead of an Ionicon", async () => {
    await render(<IconButton testID="ib" art={<AiMark />} accessibilityLabel="Insights" onPress={jest.fn()} />);
    expect(within(screen.getByTestId("ib-face")).getByTestId("ai-mark", hidden)).toBeTruthy();
    noIonicon();
  });

  it("QuickAction renders art in its circle instead of an Ionicon", async () => {
    await render(<QuickAction art={<AiMark />} label="Insights" accessibilityLabel="See insights" onPress={jest.fn()} />);
    expect(within(screen.getByRole("button", { name: "See insights" })).getByTestId("ai-mark", hidden)).toBeTruthy();
    noIonicon();
  });

  it("SettingRow renders art in its icon tile instead of an Ionicon (chevron aside)", async () => {
    await render(<SettingRow art={<AiMark />} tone="ai" label="Smart import" onPress={jest.fn()} />);
    const row = screen.getByRole("button", { name: "Smart import" });
    expect(within(row).getByTestId("ai-mark", hidden)).toBeTruthy();
    // The only Ionicon left is the trailing chevron.
    expect(ionicons()).toHaveLength(1);
    expect(ionicons()[0]).toBe(String.fromCodePoint(Ionicons.glyphMap["chevron-forward"] as number));
  });

  it("the Ionicon detector sees an icon when one is given", async () => {
    await render(<IconButton testID="ib" icon="refresh" accessibilityLabel="Refresh" onPress={jest.fn()} />);
    expect(ionicons()).toHaveLength(1);
    expect(screen.queryByTestId("ai-mark", hidden)).toBeNull();
  });

  it("Badge renders art instead of an Ionicon", async () => {
    await render(<Badge testID="bd" label="Detected" tone="ai" art={<AiMark size={14} decorative />} />);
    expect(within(screen.getByTestId("bd")).getByTestId("ai-mark", hidden)).toBeTruthy();
    noIonicon();
  });

  it("EmptyState renders art in place of the icon circle", async () => {
    await render(<EmptyState art={<AiMark size={56} />} message="Insights aren't available right now." />);
    expect(screen.getByTestId("ai-mark")).toBeTruthy();
    noIonicon();
  });

  it("Badge ai announces once: one AI text, no AI label", async () => {
    await render(<Badge tone="ai" label="AI" art={<AiMark size={14} decorative />} />);
    expect(screen.getAllByText("AI")).toHaveLength(1);
    expect(screen.queryAllByLabelText("AI")).toHaveLength(0);
  });
});

describe("hit targets and names (UI-016, PRD §8.6)", () => {
  type Host = { props: Record<string, unknown>; children: (Host | string)[] };
  const slop = (h: unknown): number => {
    if (typeof h === "number") return 2 * h;
    const s = (h ?? {}) as { top?: number; bottom?: number };
    return (s.top ?? 0) + (s.bottom ?? 0);
  };
  /**
   * The vertical hit target of a pressable host: its own minHeight, or its face's minHeight
   * plus the lip below it (chunky surfaces), plus vertical hitSlop.
   */
  const target = (el: Host): number => {
    const own = StyleSheet.flatten(el.props.style as never) ?? {};
    const face = el.children.find((c): c is Host => typeof c !== "string");
    const faceStyle = face ? (StyleSheet.flatten(face.props.style as never) ?? {}) : {};
    const ownMin = typeof own.minHeight === "number" ? own.minHeight : 0;
    const faceMin = typeof faceStyle.minHeight === "number" ? faceStyle.minHeight : 0;
    const lipDepth = typeof own.paddingBottom === "number" ? own.paddingBottom : 0;
    return Math.max(ownMin, faceMin + lipDepth) + slop(el.props.hitSlop);
  };
  /** Text content of a host subtree. */
  const text = (el: Host | string): string => (typeof el === "string" ? el : el.children.map(text).join(""));
  const named = (el: Host) => (typeof el.props.accessibilityLabel === "string" && el.props.accessibilityLabel.length > 0) || text(el).trim().length > 0;

  function ToastWithAction() {
    const toast = useToast();
    useEffect(() => toast({ message: "Transaction deleted", action: { label: "Undo", onPress: () => undefined } }), [toast]);
    return null;
  }

  const CASES: [string, () => Promise<Host>, number][] = [
    ...(["lg", "md", "sm"] as const).map((size): [string, () => Promise<Host>, number] => [
      `Button ${size}`,
      async () => {
        await render(<Button testID="b" title="Go" size={size} onPress={jest.fn()} />);
        return screen.getByTestId("b") as unknown as Host;
      },
      48,
    ]),
    [
      "IconButton",
      async () => {
        await render(<IconButton testID="ib" icon="refresh" accessibilityLabel="Refresh" onPress={jest.fn()} />);
        return screen.getByTestId("ib") as unknown as Host;
      },
      48,
    ],
    [
      "IconButton 36 (hitSlop up to 48)",
      async () => {
        await render(<IconButton testID="ib" icon="close" accessibilityLabel="Close" size={36} onPress={jest.fn()} />);
        return screen.getByTestId("ib") as unknown as Host;
      },
      48,
    ],
    [
      "Fab",
      async () => {
        await render(<Fab accessibilityLabel="Add transaction" onPress={jest.fn()} />);
        return screen.getByTestId("fab") as unknown as Host;
      },
      64,
    ],
    [
      "Pill",
      async () => {
        await render(<Pill testID="p" label="Cash" selected={false} onPress={jest.fn()} />);
        return screen.getByTestId("p") as unknown as Host;
      },
      48,
    ],
    [
      "QuickAction",
      async () => {
        await render(<QuickAction icon="add" label="New" accessibilityLabel="New transaction" onPress={jest.fn()} />);
        return screen.getByTestId("quick-action") as unknown as Host;
      },
      96,
    ],
    [
      "StreakChip",
      async () => {
        mockFetch({ "GET /api/streak": { status: 200, body: { current: 4, todayLogged: true, today: "2026-11-20", days: STREAK_DAYS } } });
        await renderWithClient(<StreakChip />);
        return (await screen.findByTestId("streak-chip")) as unknown as Host;
      },
      48,
    ],
    [
      "HealthRing",
      async () => {
        await render(
          <HealthRing month="2026-11" today="2026-11-20" onPress={jest.fn()} items={[{ categoryId: "c-g", name: "Groceries", spent: 24000, budget: 30000 }]} />,
        );
        return screen.getByTestId("health-ring") as unknown as Host;
      },
      120,
    ],
    [
      "SettingRow",
      async () => {
        await render(<SettingRow icon="pricetags" label="Categories" onPress={jest.fn()} />);
        return screen.getByRole("button", { name: "Categories" }) as unknown as Host;
      },
      64,
    ],
    [
      "Toast action",
      async () => {
        await renderWithClient(<ToastWithAction />);
        return (await screen.findByRole("button", { name: "Undo" })) as unknown as Host;
      },
      48,
    ],
  ];

  it.each(CASES)("%s: minHeight + vertical hitSlop ≥ 48 (§8.6: %#) and a name", async (_name, mount, expected) => {
    const el = await mount();
    expect(target(el)).toBeGreaterThanOrEqual(48);
    expect(target(el)).toBeGreaterThanOrEqual(expected);
    expect(named(el)).toBe(true);
  });
});
