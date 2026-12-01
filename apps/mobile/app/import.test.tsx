import { fireEvent, screen } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { mockFetch } from "../test/mock-fetch";
import { renderWithClient } from "../test/render";
import ImportScreen from "./import";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const ACCOUNTS = [{ id: "acc-eur", name: "Revolut EUR", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }];

describe("Import screen", () => {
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
});
