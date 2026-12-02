import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { StyleSheet } from "react-native";
import { MotionOverride } from "../lib/motion";
import { mockFetch } from "../test/mock-fetch";
import { renderWithClient } from "../test/render";
import { router } from "expo-router";
import { takeHandoff } from "../lib/smart-import";
import ImportScreen from "./import";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() } }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const AI_ON = { enabled: true, consented: true, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } };
const ACCOUNTS = [{ id: "acc-eur", name: "Revolut EUR", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }];

const hidden = { includeHiddenElements: true } as const;

async function importWith(result: { imported: number; duplicates: number; skipped: number }, motion?: boolean) {
  mockFetch({
    "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
    "POST /api/imports/revolut-csv": { status: 200, body: result },
  });
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file:///statement.csv", name: "revolut-2026-11.csv", mimeType: "text/csv" }],
  });
  const ui = <ImportScreen />;
  await renderWithClient(motion === undefined ? ui : <MotionOverride value={motion}>{ui}</MotionOverride>);
  await fireEvent.press(await screen.findByRole("radio", { name: "Revolut EUR" }));
  await fireEvent.press(screen.getByRole("button", { name: "Choose CSV file" }));
  await screen.findByTestId("import-result");
}

describe("Import screen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("explains in one line where the file comes from", async () => {
    mockFetch({ "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } } });
    await renderWithClient(<ImportScreen />);
    expect(await screen.findByText("Revolut app → Account → Statement → Excel/CSV")).toBeOnTheScreen();
  });

  it("uploads the chosen file to the chosen account and shows the result card", async () => {
    const calls = mockFetch({
      "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
      "POST /api/imports/revolut-csv": { status: 200, body: { imported: 6, duplicates: 0, skipped: 2 } },
    });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///statement.csv", name: "revolut-2026-11.csv", mimeType: "text/csv" }],
    });
    await renderWithClient(<ImportScreen />);
    await fireEvent.press(await screen.findByRole("radio", { name: "Revolut EUR" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose CSV file" }));
    expect(await screen.findByText("6 imported · 0 duplicates · 2 skipped (pending or reverted)")).toBeOnTheScreen();
    const post = calls.find((c) => c.path === "/api/imports/revolut-csv")!;
    expect(post.body).toBeInstanceOf(FormData);
    expect((post.body as FormData).get("accountId")).toBe("acc-eur");
  });

  it("hands a CSV with other columns to Smart import, with the chosen account", async () => {
    mockFetch({
      "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
      "GET /api/ai/status": { status: 200, body: AI_ON },
      "POST /api/imports/revolut-csv": { status: 422, body: { error: "Missing column: Type" } },
    });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///other.csv", name: "other-bank.csv", mimeType: "text/csv", size: 1200 }],
    });
    await renderWithClient(<ImportScreen />);
    await screen.findByText("Try Smart import for other banks, PDFs or photos");
    await fireEvent.press(await screen.findByRole("radio", { name: "Revolut EUR" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose CSV file" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/smart-import"));
    expect(takeHandoff()).toEqual({ file: expect.objectContaining({ name: "other-bank.csv", uri: "file:///other.csv" }), accountId: "acc-eur" });
    expect(screen.queryByText("Missing column: Type")).toBeNull();
  });

  it("celebrates rows imported: Clink cheer at 96 and the success haptic", async () => {
    await importWith({ imported: 6, duplicates: 0, skipped: 2 });
    const result = screen.getByTestId("import-result");
    expect(within(result).getByText("6 imported · 0 duplicates · 2 skipped (pending or reverted)")).toBeOnTheScreen();
    const clink = within(result).getByTestId("clink-cheer", hidden);
    expect(StyleSheet.flatten(clink.props.style)).toMatchObject({ width: 96, height: 96 });
    expect(within(result).queryByTestId("success-check", hidden)).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    // Motion off (Jest default): no confetti.
    expect(screen.queryByTestId("confetti", hidden)).toBeNull();
  });

  it("bursts confetti with motion on", async () => {
    await importWith({ imported: 6, duplicates: 0, skipped: 2 }, true);
    expect(screen.getByTestId("confetti", hidden)).toBeTruthy();
    expect(screen.getByTestId("clink-cheer", hidden)).toBeTruthy();
  });

  it("shows Clink idle at 96 and no confetti when nothing new was imported", async () => {
    await importWith({ imported: 0, duplicates: 6, skipped: 2 }, true);
    const result = screen.getByTestId("import-result");
    expect(within(result).getByText("0 imported · 6 duplicates · 2 skipped (pending or reverted)")).toBeOnTheScreen();
    expect(StyleSheet.flatten(within(result).getByTestId("clink-idle", hidden).props.style)).toMatchObject({ width: 96, height: 96 });
    expect(screen.queryByTestId("clink-cheer", hidden)).toBeNull();
    expect(screen.queryByTestId("confetti", hidden)).toBeNull();
    expect(Haptics.notificationAsync).not.toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  });
});
