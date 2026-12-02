import { fireEvent, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { renderRouter } from "expo-router/testing-library";
import { StyleSheet, Text } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride, springs } from "../../lib/motion";
import { palettes } from "../../lib/theme";
import TabsLayout from "./_layout";

const c = palettes.light;
const blank = (name: string) => {
  const Blank = () => <Text>{`${name} screen`}</Text>;
  Blank.displayName = `${name}Screen`;
  return Blank;
};
const routes = {
  "(tabs)/_layout": TabsLayout,
  "(tabs)/index": blank("Home"),
  "(tabs)/transactions": blank("Transactions"),
  "(tabs)/budgets": blank("Budgets"),
  "(tabs)/accounts": blank("Accounts"),
  "(tabs)/settings": blank("Settings"),
};

const TABS = ["home", "transactions", "budgets", "accounts", "settings"] as const;
const TITLES = ["Home", "Transactions", "Budgets", "Accounts", "Settings"];

const pills = () => screen.queryAllByTestId(/^tab-pill-/);
/** The tab button (role "button" on iOS) that holds the tab's label. */
const tabButtons = () => screen.getAllByRole("button").filter((b) => TITLES.some((t) => within(b).queryByText(t)));
const tabButton = (title: string) => {
  const found = tabButtons().filter((b) => within(b).queryByText(title));
  expect(found).toHaveLength(1);
  return found[0]!;
};
const tabLabel = (title: string) =>
  within(tabButton(title)).getAllByText(title).find((n) => StyleSheet.flatten(n.props.style)?.fontSize === 11)!;

async function renderTabs(initialUrl = "/") {
  await renderRouter(routes, { initialUrl });
}

afterEach(() => {
  jest.restoreAllMocks();
  (Haptics.selectionAsync as jest.Mock).mockClear();
});

describe("Tab bar", () => {
  it("keeps exactly five tabs titled Home, Transactions, Budgets, Accounts, Settings", async () => {
    await renderTabs();
    const tabs = tabButtons();
    expect(tabs).toHaveLength(5);
    expect(tabs.map((b) => TITLES.find((t) => within(b).queryByText(t)))).toEqual(TITLES);
    for (const t of TITLES) expect(tabButton(t)).toBeOnTheScreen();
  });

  it("styles the bar: minHeight 64 + inset, surface background, 2 px outline top border, no shadow", async () => {
    await renderTabs();
    // The bar is the View around the row of tab buttons (role "tablist").
    type Node = { props: Record<string, unknown>; children: (Node | string)[] | null };
    const find = (n: Node): Node | undefined => {
      const kids = (n.children ?? []).filter((k): k is Node => typeof k !== "string");
      if (kids.some((k) => k.props.role === "tablist")) return n;
      for (const k of kids) {
        const hit = find(k);
        if (hit) return hit;
      }
      return undefined;
    };
    const bar = find(screen.toJSON() as unknown as Node)!;
    const style = StyleSheet.flatten(bar.props.style as object) as Record<string, unknown>;
    expect(style.minHeight).toBe(64); // bottom inset is 0 under Jest
    expect(style.backgroundColor).toBe(c.surface);
    expect(style.borderTopWidth).toBe(2);
    expect(style.borderTopColor).toBe(c.outline);
    expect(style.elevation).toBe(0);
    expect(style.shadowOpacity ?? 0).toBe(0);
    expect(style.boxShadow).toBeUndefined();
  });

  it("draws one 56×32 primarySoft pill with a filled 26 primary icon on the focused tab only", async () => {
    await renderTabs();
    expect(pills()).toHaveLength(1);
    const pill = screen.getByTestId("tab-pill-home");
    expect(StyleSheet.flatten(pill.props.style)).toMatchObject({ width: 56, height: 32, borderRadius: 16, backgroundColor: "#E9E4FF" });
    expect(c.primarySoft).toBe("#E9E4FF");
    const icon = StyleSheet.flatten(within(tabButton("Home")).getByTestId("tab-icon-home").props.style);
    expect(icon.fontSize).toBe(26);
    expect(icon.color).toBe("#5B3DF5");

    const label = tabLabel("Home");
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ fontFamily: "Nunito_800ExtraBold", fontSize: 11, color: c.primaryText });
  });

  it("gives unfocused tabs no pill, an outline muted icon and a Bold 11 label", async () => {
    await renderTabs();
    for (const t of TABS.slice(1)) expect(screen.queryByTestId(`tab-pill-${t}`)).toBeNull();
    const button = tabButton("Budgets");
    const outline = StyleSheet.flatten(within(button).getByTestId("tab-icon-budgets-outline").props.style);
    expect(outline.fontSize).toBe(26);
    expect(outline.color).toBe("#5E5A85");
    expect(c.muted).toBe("#5E5A85");
    expect(StyleSheet.flatten(tabLabel("Budgets").props.style)).toMatchObject({
      fontFamily: "Nunito_700Bold",
      fontSize: 11,
      color: c.muted,
    });
  });

  it("drops the vertical padding of every tab button so the 32 px icon and 14 px label fit the 64 px bar", async () => {
    await renderTabs();
    for (const t of TITLES) {
      const style = StyleSheet.flatten(tabButton(t).props.style) ?? {};
      expect(style.paddingTop ?? style.paddingVertical ?? style.padding ?? 0).toBe(0);
      expect(style.paddingBottom ?? style.paddingVertical ?? style.padding ?? 0).toBe(0);
    }
  });

  it("moves the single pill to the pressed tab", async () => {
    await renderTabs();
    for (const [i, t] of TITLES.entries()) {
      await fireEvent.press(tabButton(t));
      expect(await screen.findByText(`${t} screen`)).toBeOnTheScreen();
      expect(pills()).toHaveLength(1);
      expect(screen.getByTestId(`tab-pill-${TABS[i]}`)).toBeOnTheScreen();
    }
  });

  it("calls Haptics.selectionAsync once when an unfocused tab is pressed, not for the focused one", async () => {
    await renderTabs();
    await fireEvent.press(tabButton("Home"));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    await fireEvent.press(tabButton("Budgets"));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("bounces the newly focused icon with withSequence(withSpring(1.18), withSpring(1)) when motion is on", async () => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    const spring = jest.spyOn(Reanimated, "withSpring");
    await renderRouter(
      {
        ...routes,
        _layout: () => {
          const { Slot } = jest.requireActual("expo-router");
          return (
            <MotionOverride value={true}>
              <Slot />
            </MotionOverride>
          );
        },
      },
      { initialUrl: "/" },
    );
    expect(seq).not.toHaveBeenCalled();
    await fireEvent.press(tabButton("Budgets"));
    expect(seq).toHaveBeenCalledTimes(1);
    expect(spring.mock.calls).toEqual([
      [1.18, springs.bounce],
      [1, springs.bounce],
    ]);
  });

  it("does not bounce with motion off", async () => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    await renderTabs();
    await fireEvent.press(tabButton("Budgets"));
    expect(await screen.findByText("Budgets screen")).toBeOnTheScreen();
    expect(seq).not.toHaveBeenCalled();
  });
});
