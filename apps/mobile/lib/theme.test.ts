import { BADGE_TONES, toneColors } from "../components/Badge";
import { buttonColors, type ButtonVariant } from "../components/ui";
import { contrast } from "./contrast";
import { palette, palettes, type Colors, type Scheme } from "./theme";
import { lip, radius, type } from "./tokens";

// PRD §8.2, every row: [token, light, dark].
const TABLE: [keyof Colors, string, string][] = [
  ["background", "#FFFDF7", "#14122B"],
  ["surface", "#FFFFFF", "#1D1A3A"],
  ["surface2", "#F3F0FF", "#262250"],
  ["surface3", "#ECE8F8", "#2E2870"],
  ["outline", "#E8E4F5", "#3A3566"],
  ["outlineStrong", "#8F89B8", "#8A84B8"],
  ["text", "#111418", "#FFFDF7"],
  ["muted", "#5E5A85", "#B8B5D6"],
  ["primary", "#5B3DF5", "#6C4CF5"],
  ["primaryLip", "#3F25C7", "#3F25C7"],
  ["onPrimary", "#FFFFFF", "#FFFFFF"],
  ["primaryText", "#5B3DF5", "#C4B5FD"],
  ["primarySoft", "#E9E4FF", "#2E2870"],
  ["gold", "#FFC21A", "#FFC21A"],
  ["goldLip", "#D9A000", "#D9A000"],
  ["onGold", "#3A2A00", "#3A2A00"],
  ["goldText", "#8A5A00", "#FFC21A"],
  ["goldSoft", "#FFF3CC", "#3A2E12"],
  ["goldSoftLip", "#F2D98A", "#5A4A1E"],
  ["mint", "#12B886", "#2EE6A8"],
  ["mintLip", "#0B7A58", "#0B7A58"],
  ["onMint", "#06281D", "#06281D"],
  ["income", "#15803D", "#2EE6A8"],
  ["incomeText", "#146C34", "#2EE6A8"],
  ["incomeSoft", "#E3F8EF", "#163A33"],
  ["danger", "#C62828", "#FF7A86"],
  ["dangerSolid", "#C62828", "#C62828"],
  ["onDanger", "#FFFFFF", "#FFFFFF"],
  ["dangerLip", "#8E1B1B", "#8E1B1B"],
  ["dangerOutline", "#F5C2C2", "#5A2A33"],
  ["coral", "#FF4D5E", "#FF4D5E"],
  ["dangerSoft", "#FDECEC", "#3A1A24"],
  ["warning", "#8F5500", "#FBBF24"],
  ["warningSoft", "#FFF4E0", "#3A2E12"],
  ["fillOk", "#0B8F68", "#2EE6A8"],
  ["fillWatch", "#A87400", "#FFC21A"],
  ["fillOver", "#E0283A", "#FF4D5E"],
  ["transfer", "#8A8F98", "#8A8F98"],
  ["ai", "#A21CAF", "#E879F9"],
  ["aiSoft", "#FBEAFE", "#2A1840"],
  ["aiFrom", "#06B6D4", "#22D3EE"],
  ["aiTo", "#6D5DFC", "#8B7BFF"],
  ["disabledText", "#8F89B8", "#6E6A99"],
  ["disabledLip", "#D6D1EA", "#2E2870"],
  ["clinkInk", "#111418", "#111418"],
  ["overlay", "rgba(17,20,24,.45)", "rgba(0,0,0,.6)"],
  ["inverse", "#111418", "#FFFDF7"],
  ["onInverse", "#FFFDF7", "#111418"],
  ["toastAction", "#C4B5FD", "#6C4CF5"],
  ["toastSuccessIcon", "#12B886", "#146C34"],
  ["toastDangerIcon", "#FF4D5E", "#C62828"],
];

// PRD §8.2 "Required contrast pairs" (text, ≥ 4.5:1): [foreground, background].
const TEXT_PAIRS: Record<Scheme, [keyof Colors, keyof Colors][]> = {
  light: [
    ["text", "background"], ["text", "surface"],
    ["muted", "background"], ["muted", "surface"], ["muted", "surface2"], ["muted", "surface3"],
    ["onPrimary", "primary"], ["primaryText", "background"], ["primaryText", "surface"],
    ["primaryLip", "primarySoft"], ["primaryText", "primarySoft"],
    ["onGold", "gold"], ["goldText", "background"], ["goldText", "goldSoft"],
    ["onMint", "mint"],
    ["income", "background"], ["income", "surface"], ["incomeText", "incomeSoft"],
    ["danger", "background"], ["danger", "surface"], ["onDanger", "dangerSolid"], ["danger", "dangerSoft"],
    ["warning", "warningSoft"],
    ["ai", "surface"], ["ai", "aiSoft"], ["ai", "background"],
    ["onInverse", "inverse"], ["toastAction", "inverse"], ["clinkInk", "gold"],
  ],
  dark: [
    ["text", "background"], ["text", "surface"],
    ["muted", "background"], ["muted", "surface"], ["muted", "surface2"], ["muted", "surface3"],
    ["onPrimary", "primary"], ["primaryText", "surface"], ["primaryText", "primarySoft"],
    ["onGold", "gold"], ["goldText", "background"], ["goldText", "surface"],
    ["income", "background"], ["income", "surface"], ["incomeText", "incomeSoft"],
    ["danger", "background"], ["danger", "surface"], ["danger", "dangerSoft"], ["onDanger", "dangerSolid"],
    ["warning", "surface"], ["warning", "warningSoft"],
    ["ai", "surface"], ["ai", "aiSoft"],
    ["transfer", "surface"], ["transfer", "background"],
    ["onInverse", "inverse"], ["toastAction", "inverse"], ["clinkInk", "gold"],
  ],
};

// PRD §8.2 "Non-text pairs" (≥ 3:1), asserted in both schemes.
const NON_TEXT_PAIRS: [keyof Colors, keyof Colors][] = [
  ["primary", "background"], ["primary", "surface"],
  ["outlineStrong", "surface"], ["outlineStrong", "background"],
  ["fillOk", "primarySoft"], ["fillWatch", "primarySoft"], ["fillOver", "primarySoft"],
  ["fillOk", "surface"], ["fillWatch", "surface"], ["fillOver", "surface"],
  ["toastSuccessIcon", "inverse"], ["toastDangerIcon", "inverse"],
];

describe("palette (PRD §8.2)", () => {
  it("keeps the four locked light values", () => {
    expect(palette.light.text).toBe("#111418");
    expect(palette.light.income).toBe("#15803D");
    expect(palette.light.danger).toBe("#C62828");
    expect(palette.light.transfer).toBe("#8A8F98");
  });

  it.each(TABLE)("%s is %s light and %s dark", (key, light, dark) => {
    expect(palette.light[key]).toBe(light);
    expect(palette.dark[key]).toBe(dark);
  });

  it("has no hex token outside the §8.2 table", () => {
    const known = new Set<string>(TABLE.map(([k]) => k));
    for (const scheme of ["light", "dark"] as const) {
      const extra = Object.entries(palette[scheme]).filter(([k, v]) => v.startsWith("#") && !known.has(k));
      expect(extra).toEqual([]);
    }
  });

  it("keeps `palettes` as an alias", () => {
    expect(palettes).toBe(palette);
  });
});

describe.each(["light", "dark"] as const)("contrast guard, %s", (scheme) => {
  const c = palette[scheme];

  it.each(TEXT_PAIRS[scheme])("text %s/%s is at least 4.5:1", (fg, bg) => {
    const ratio = contrast(c[fg], c[bg]);
    if (ratio < 4.5) throw new Error(`${fg}/${bg} is ${ratio.toFixed(2)}:1 in ${scheme}, below 4.5:1`);
  });

  it.each(NON_TEXT_PAIRS)("non-text %s/%s is at least 3:1", (fg, bg) => {
    const ratio = contrast(c[fg], c[bg]);
    if (ratio < 3) throw new Error(`${fg}/${bg} is ${ratio.toFixed(2)}:1 in ${scheme}, below 3:1`);
  });
});

// UI-016: the pairs components actually draw, read from the components' own colour maps.
const BUTTON_VARIANTS: ButtonVariant[] = ["primary", "secondary", "success", "gold", "danger", "dangerSolid", "ghost"];

describe.each(["light", "dark"] as const)("component text pairs, %s (UI-016)", (scheme) => {
  const c = palette[scheme];
  const atLeast = (what: string, fg: string, bg: string) => {
    const ratio = contrast(fg, bg);
    if (ratio < 4.5) throw new Error(`${what}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1 in ${scheme}, below 4.5:1`);
  };

  it.each(BADGE_TONES)("Badge %s fg/bg is at least 4.5:1", (tone) => {
    const { fg, bg } = toneColors(tone, c);
    atLeast(`Badge ${tone}`, fg, bg);
  });

  it.each(BUTTON_VARIANTS)("Button %s label/face is at least 4.5:1", (variant) => {
    const { fg, face } = buttonColors(variant, c);
    // A ghost button has no face: its label sits on the page or a card.
    const faces = face === "transparent" ? [c.background, c.surface] : [face];
    for (const bg of faces) atLeast(`Button ${variant}`, fg, bg);
  });

  it.each([
    ["onInverse", "inverse"],
    ["toastAction", "inverse"],
  ] as const)("Toast %s/%s is at least 4.5:1", (fg, bg) => atLeast(`Toast ${fg}`, c[fg], c[bg]));

  it.each([
    ["onGold", "gold"],
    ["goldText", "goldSoft"],
  ] as const)("StreakChip %s/%s is at least 4.5:1", (fg, bg) => atLeast(`StreakChip ${fg}`, c[fg], c[bg]));
});

describe("tokens (PRD §8.3, §8.4)", () => {
  it("exports the radius and lip scales", () => {
    expect(radius).toEqual({ xs: 8, sm: 12, md: 16, lg: 20, xl: 28, pill: 999 });
    expect(lip).toEqual({ button: 4, buttonSm: 3, icon: 3, fab: 5, card: 4, hero: 6 });
  });

  const SCALE: [string, number, number, string, number, number][] = [
    // style, size, line height, family, letter spacing, maxFontSizeMultiplier
    ["display", 44, 50, "Nunito_900Black", -0.5, 1.3],
    ["displaySm", 32, 38, "Nunito_900Black", -0.3, 1.3],
    ["title1", 28, 34, "Nunito_800ExtraBold", -0.3, 1.6],
    ["title2", 22, 28, "Nunito_800ExtraBold", -0.2, 1.6],
    ["headline", 17, 22, "Nunito_800ExtraBold", 0, 1.6],
    ["body", 16, 24, "Nunito_500Medium", 0, 1.6],
    ["callout", 15, 20, "Nunito_700Bold", 0, 1.6],
    ["caption", 13, 18, "Nunito_700Bold", 0, 1.6],
    ["overline", 12, 16, "Nunito_800ExtraBold", 0.8, 1.6],
    ["button", 17, 22, "Nunito_800ExtraBold", 0.2, 1.6],
    ["buttonSm", 14, 18, "Nunito_800ExtraBold", 0.2, 1.6],
    ["tabLabel", 11, 14, "Nunito_700Bold", 0.2, 1.3],
    ["amountInput", 44, 52, "Nunito_900Black", -0.5, 1.3],
    ["badge", 12, 16, "Nunito_800ExtraBold", 0.4, 1.2],
  ];

  it("has exactly the §8.3 styles", () => {
    expect(Object.keys(type).sort()).toEqual(SCALE.map(([k]) => k).sort());
  });

  it.each(SCALE)("%s is %i/%i %s, spacing %d, max scale %d", (key, size, lh, fam, ls, max) => {
    const s = type[key as keyof typeof type] as Record<string, unknown>;
    expect(s).toMatchObject({ fontSize: size, lineHeight: lh, fontFamily: fam, letterSpacing: ls, maxFontSizeMultiplier: max });
    expect(s).not.toHaveProperty("fontWeight");
  });

  it("makes amounts tabular and labels uppercase", () => {
    expect(type.display.fontVariant).toEqual(["tabular-nums"]);
    expect(type.displaySm.fontVariant).toEqual(["tabular-nums"]);
    expect(type.amountInput.fontVariant).toEqual(["tabular-nums"]);
    expect(type.overline.textTransform).toBe("uppercase");
    expect(type.badge.textTransform).toBe("uppercase");
  });
});
