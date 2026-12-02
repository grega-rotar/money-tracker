import { fireEvent, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { StyleSheet, Text } from "react-native";
import { Button } from "../../components/ui";
import { palette } from "../../lib/theme";
import { getPrefs, resetPrefsCache } from "../../lib/prefs";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import SettingsScreen from "./settings";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { email: "ana@example.test" } } }),
    signOut: jest.fn(async () => undefined),
    getSession: jest.fn(async () => undefined),
  },
}));

const L = palette.light;
const secureStore = jest.requireMock("expo-secure-store") as { __store: Map<string, string> };

function seedApi() {
  mockFetch({
    "GET /api/me": { status: 200, body: { email: "ana@example.test", baseCurrency: "EUR" } },
    "GET /api/ai/status": { status: 200, body: { enabled: true, consented: true } },
  });
}

type Host = { type: unknown; props: Record<string, unknown>; children: (Host | string)[] };

/** Every host Text string, in render order (outermost Text only). */
function texts(node: Host = screen.root as unknown as Host): string[] {
  if (node.type === "Text") {
    const flat = (n: Host | string): string => (typeof n === "string" ? n : n.children.map(flat).join(""));
    const s = flat(node);
    return s ? [s] : [];
  }
  return node.children.flatMap((c) => (typeof c === "string" ? [] : texts(c)));
}

/** Waits for /me and /ai/status so later updates do not land outside act. */
const settled = async () => {
  await screen.findByRole("button", { name: "Base currency" });
  await screen.findByRole("button", { name: "Smart import" });
};

afterEach(() => {
  secureStore.__store.clear();
  resetPrefsCache();
  jest.clearAllMocks();
});

describe("Settings: Motion and haptics (PRD UI-015)", () => {
  it("renders Motion and haptics as the first section, with Haptics on and Reduce motion off", async () => {
    seedApi();
    await renderWithClient(<SettingsScreen />);
    await settled();
    const haptics = screen.getByRole("switch", { name: "Haptics" });
    const reduce = screen.getByRole("switch", { name: "Reduce motion" });
    expect(haptics).toBeChecked();
    expect(reduce).not.toBeChecked();
    const t = texts();
    const sections = ["Motion and haptics", "Money", "Import and banks", "Account"];
    const at = sections.map((s) => t.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // Nothing but the heading and the profile card comes before it.
    expect(t.slice(0, at[0])).toEqual(["Settings", "A", "Signed in as ana@example.test"]); // "A": the avatar initial
    // Both rows sit in the new section, before Money.
    expect(t.indexOf("Haptics")).toBeGreaterThan(at[0]!);
    expect(t.indexOf("Reduce motion")).toBeLessThan(at[1]!);
    // Your data is web only.
    expect(t).not.toContain("Your data");
  });

  it("keeps the existing groups' rows and order after Motion and haptics", async () => {
    seedApi();
    await renderWithClient(<SettingsScreen />);
    await settled();
    await screen.findByRole("button", { name: "Base currency" });
    await screen.findByRole("button", { name: "Smart import" });
    const rows = screen.getAllByRole("button").map((b) => b.props.accessibilityLabel);
    expect(rows).toEqual([
      "Base currency",
      "Categories",
      "Recurring payments",
      "Smart import",
      "Import Revolut CSV",
      "Banks",
      "Log out",
      "Delete account",
    ]);
  });

  it("switches use primary on, outlineStrong off and a white thumb in light", async () => {
    seedApi();
    await renderWithClient(<SettingsScreen />);
    await settled();
    for (const name of ["Haptics", "Reduce motion"]) {
      const sw = screen.getByRole("switch", { name });
      expect(sw.props.onTintColor).toBe("#5B3DF5");
      expect(sw.props.tintColor).toBe("#8F89B8");
      expect(sw.props.thumbTintColor).toBe("#FFFFFF");
    }
    expect(L.primary).toBe("#5B3DF5");
    expect(L.outlineStrong).toBe("#8F89B8");
    expect(L.surface).toBe("#FFFFFF");
  });

  it("each icon tile is 36×36, radius 12, on its tone's soft background", async () => {
    seedApi();
    await renderWithClient(<SettingsScreen />);
    await settled();
    await screen.findByRole("button", { name: "Smart import" });
    const tiles = screen.getAllByTestId("setting-icon-tile");
    expect(tiles).toHaveLength(10); // 2 switches + 8 rows
    for (const tile of tiles) {
      const s = StyleSheet.flatten(tile.props.style);
      expect([s.width, s.height, s.borderRadius]).toEqual([36, 36, 12]);
    }
    const bg = (label: string) =>
      StyleSheet.flatten(within(screen.getByRole("button", { name: label })).getByTestId("setting-icon-tile").props.style).backgroundColor;
    expect(bg("Categories")).toBe(L.primarySoft);
    expect(bg("Smart import")).toBe(L.aiSoft);
    expect(bg("Delete account")).toBe(L.dangerSoft);
    expect(StyleSheet.flatten(tiles[0]!.props.style).backgroundColor).toBe(L.primarySoft);
  });

  it("toggling persists the prefs and applies them at once", async () => {
    seedApi();
    await renderWithClient(<SettingsScreen />);
    await settled();
    await fireEvent(screen.getByRole("switch", { name: "Reduce motion" }), "valueChange", true);
    expect(screen.getByRole("switch", { name: "Reduce motion" })).toBeChecked();
    expect(getPrefs()).toEqual({ haptics: true, reduceMotion: true });
    expect(JSON.parse(secureStore.__store.get("prefs.v1")!)).toEqual({ haptics: true, reduceMotion: true });
  });

  it("with the Haptics switch off, pressing a Button calls expo-haptics zero times", async () => {
    seedApi();
    await renderWithClient(
      <>
        <SettingsScreen />
        <Button testID="probe" title="Probe" onPress={jest.fn()} />
        <Text>end</Text>
      </>,
    );
    await settled();
    // Sanity: on by default, a press plays a selection haptic.
    await fireEvent(screen.getByTestId("probe"), "pressIn");
    await fireEvent(screen.getByTestId("probe"), "pressOut");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    jest.clearAllMocks();

    await fireEvent(screen.getByRole("switch", { name: "Haptics" }), "valueChange", false);
    expect(screen.getByRole("switch", { name: "Haptics" })).not.toBeChecked();
    await fireEvent(screen.getByTestId("probe"), "pressIn");
    await fireEvent(screen.getByTestId("probe"), "pressOut");
    await fireEvent.press(screen.getByTestId("probe"));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
