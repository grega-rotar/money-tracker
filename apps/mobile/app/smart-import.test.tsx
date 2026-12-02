import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { mockFetch } from "../test/mock-fetch";
import { renderWithClient } from "../test/render";
import { handOffToSmartImport } from "../lib/smart-import";
import type { SmartImportDraft, SmartImportRow } from "../lib/types";
import SmartImportScreen from "./smart-import";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const AI_ON = { enabled: true, consented: true, limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 } };
const ACCOUNTS = [
  { id: "acc-eur", name: "Revolut EUR", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null },
  { id: "acc-cash", name: "Cash", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null },
];
const CATEGORIES = [
  { id: "c-groceries", name: "Groceries", icon: "cart", color: "#008a17" },
  { id: "c-shopping", name: "Shopping", icon: "bag", color: "#00b894" },
  { id: "c-subs", name: "Subscriptions", icon: "repeat", color: "#ec4647" },
];

function row(i: number, over: Partial<SmartImportRow>): SmartImportRow {
  return {
    i,
    date: "2026-11-03",
    amount: -1000,
    currency: "EUR",
    description: `Row ${i}`,
    merchant: null,
    accountId: "acc-eur",
    categoryId: null,
    categorySource: null,
    confidence: 0.9,
    isTransfer: false,
    transferMatchId: null,
    duplicate: null,
    duplicateOfId: null,
    include: true,
    ...over,
  };
}

const ROWS = [
  row(0, { description: "LIDL LJUBLJANA", merchant: "Lidl", amount: -2340, categoryId: "c-groceries", categorySource: "ai", confidence: 0.92 }),
  row(1, { description: "Mystery shop", amount: -1500, confidence: 0.4 }),
  row(2, { description: "Spotify", amount: -1099, categoryId: "c-subs", duplicate: "exact", duplicateOfId: "t-1", include: false }),
  row(3, { description: "LIDL MARIBOR", merchant: "Lidl", amount: -1200, date: "2026-11-05", confidence: 0.7 }),
];

function draft(over: Partial<SmartImportDraft> = {}): SmartImportDraft {
  return {
    id: "d-1",
    status: "ready",
    filename: "statement-nov.pdf",
    fileType: "pdf",
    document: { kind: "bank_statement", institution: "Example Bank", accountLabel: null, currency: "EUR", periodFrom: null, periodTo: null },
    rows: ROWS,
    skipped: 0,
    warnings: [],
    error: null,
    errorCode: null,
    result: null,
    createdAt: "2026-11-30T10:00:00Z",
    expiresAt: "2026-12-07T10:00:00Z",
    ...over,
  };
}

function routes(extra: Parameters<typeof mockFetch>[0] = {}) {
  return mockFetch({
    "GET /api/ai/status": { status: 200, body: AI_ON },
    "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
    "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
    "GET /api/imports/smart": { status: 200, body: { items: [] } },
    "POST /api/imports/smart": { status: 202, body: { id: "d-1", status: "processing" } },
    ...extra,
  });
}

function pickFile(name = "statement-nov.pdf", size = 2048) {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: `file:///${name}`, name, size, mimeType: name.endsWith(".pdf") ? "application/pdf" : "text/csv" }],
  });
}

describe("Smart import", () => {
  beforeEach(() => jest.clearAllMocks());

  it("is hidden behind a calm fallback when AI is off", async () => {
    mockFetch({
      "GET /api/ai/status": { status: 200, body: { ...AI_ON, enabled: false } },
      "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
    });
    await renderWithClient(<SmartImportScreen />);
    expect(await screen.findByText("Smart import isn't available right now. You can still import a Revolut CSV.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Choose a file" })).toBeNull();
    // AI unavailable: the AiMark at 56, no Clink.
    expect(screen.getByRole("image", { name: "AI" }).props.style).toMatchObject({ width: 56, height: 56 });
    expect(screen.queryAllByTestId(/^clink-/, { includeHiddenElements: true })).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: "Import Revolut CSV" }));
    expect(router.replace).toHaveBeenCalledWith("/import");
  });

  it("asks for consent first and posts it on Allow", async () => {
    let consented = false;
    const calls = routes({
      "GET /api/ai/status": () => ({ status: 200, body: { ...AI_ON, consented } }),
      "POST /api/ai/consent": () => {
        consented = true;
        return { status: 200, body: { consented: true } };
      },
    });
    await renderWithClient(<SmartImportScreen />);
    expect(await screen.findByTestId("ai-consent")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));
    await screen.findByRole("button", { name: "Choose a file" });
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/ai/consent")).toBe(true);
  });

  it("starts on a CSV handed over from the Revolut quick import, with its account", async () => {
    const calls = routes();
    handOffToSmartImport({ name: "other-bank.csv", uri: "file:///other-bank.csv", mimeType: "text/csv", size: 1200 }, "acc-eur");
    await renderWithClient(<SmartImportScreen />);
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/api/imports/smart")).toBe(true));
    const post = calls.find((c) => c.method === "POST" && c.path === "/api/imports/smart")!;
    expect((post.body as FormData).get("accountId")).toBe("acc-eur");
  });

  it("refuses a file over 100 MB without uploading it", async () => {
    const calls = routes();
    pickFile("huge.pdf", 101 * 1024 * 1024);
    await renderWithClient(<SmartImportScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
    expect(await screen.findByText("This file is too big. The limit is 100 MB.")).toBeOnTheScreen();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("uploads, polls while analysing, reviews and commits only what the user kept", async () => {
    let polls = 0;
    const calls = routes({
      "GET /api/imports/smart/d-1": () => (++polls === 1 ? { status: 200, body: draft({ status: "processing", rows: null, document: null }) } : { status: 200, body: draft() }),
      "POST /api/imports/smart/d-1/commit": { status: 200, body: { imported: 2, duplicates: 0, skipped: 0 } },
    });
    pickFile();
    await renderWithClient(<SmartImportScreen />);

    // Step 1 → 2: the file goes up with the optional account, and the analysing state shows.
    await fireEvent.press(await screen.findByRole("radio", { name: "Revolut EUR" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose a file" }));
    expect(await screen.findByTestId("smart-import-analysing")).toBeOnTheScreen();
    expect(within(screen.getByTestId("smart-import-analysing")).getByTestId("ai-mark-thinking", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Reading your file…" })).toBeOnTheScreen();
    const post = calls.find((c) => c.method === "POST" && c.path === "/api/imports/smart")!;
    expect((post.body as FormData).get("accountId")).toBe("acc-eur");

    // Step 3: review after the next poll. Unsure and uncategorised rows are "to check".
    expect(await screen.findByTestId("smart-import-review", {}, { timeout: 6000 })).toBeOnTheScreen();
    expect(screen.getByText("4 transactions found")).toBeOnTheScreen();
    // The document line and Detected badges lead with a decorative AiMark 14, not an Ionicon.
    const badgeMarks = screen.getAllByTestId("ai-mark", { includeHiddenElements: true });
    expect(badgeMarks.length).toBeGreaterThanOrEqual(1);
    for (const m of badgeMarks) expect(m.props).toMatchObject({ accessible: false, style: { width: 14, height: 14 } });
    expect(screen.getByText("2 to check")).toBeOnTheScreen();
    expect(screen.getAllByTestId("smart-import-row")).toHaveLength(2);
    expect(screen.getAllByTestId("confidence-badge")).toHaveLength(2);
    expect(screen.getByText("Unsure")).toBeOnTheScreen(); // Mystery shop, low
    expect(screen.getByText("Check")).toBeOnTheScreen(); // LIDL MARIBOR, medium

    await fireEvent.press(screen.getByRole("tab", { name: "All" }));
    expect(screen.getAllByTestId("smart-import-row")).toHaveLength(4);
    expect(screen.getByText("Already imported")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Include Spotify" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add 3 transactions" })).toBeOnTheScreen();

    // One tap on the chip, one tap on a tile: the category is set and the sheet closes.
    await fireEvent.press(screen.getByRole("button", { name: "Pick category for Mystery shop" }));
    const sheet = await screen.findByTestId("category-sheet");
    await fireEvent.press(within(sheet).getByRole("radio", { name: "Shopping" }));
    expect(await screen.findByRole("button", { name: "Category Shopping. Change" })).toBeOnTheScreen();

    // Picking a category for a repeated merchant offers to apply it to all of them.
    await fireEvent.press(screen.getByRole("button", { name: "Pick category for LIDL MARIBOR" }));
    await fireEvent.press(within(await screen.findByTestId("category-sheet")).getByRole("radio", { name: "Groceries" }));
    expect(screen.queryByRole("button", { name: /Set category for all/ })).toBeNull(); // the other Lidl row is already Groceries

    // Leaving a row out updates the count.
    await fireEvent.press(screen.getByRole("checkbox", { name: "Include LIDL LJUBLJANA" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add 2 transactions" }));

    expect(await screen.findByTestId("smart-import-result")).toBeOnTheScreen();
    expect(screen.getByText("transactions added")).toBeOnTheScreen();
    expect(screen.getByText("2 added · 0 duplicates skipped · 2 left out")).toBeOnTheScreen();

    const commit = calls.find((c) => c.path === "/api/imports/smart/d-1/commit")!;
    expect(commit.body).toEqual({
      rows: [
        { i: 0, include: false },
        { i: 1, include: true, categoryId: "c-shopping" },
        { i: 2, include: false },
        { i: 3, include: true, categoryId: "c-groceries" },
      ],
    });
  }, 20000);

  it("offers to set the category for every row of the same merchant", async () => {
    const rows = [
      row(0, { description: "BOLT RIDE 1", merchant: "Bolt" }),
      row(1, { description: "BOLT RIDE 2", merchant: "Bolt" }),
      row(2, { description: "BOLT RIDE 3", merchant: "Bolt" }),
    ];
    const calls = routes({
      "POST /api/imports/smart": { status: 202, body: { id: "d-1", status: "ready" } },
      "GET /api/imports/smart/d-1": { status: 200, body: draft({ rows }) },
      "POST /api/imports/smart/d-1/commit": { status: 200, body: { imported: 3, duplicates: 0, skipped: 0 } },
    });
    pickFile("bolt.csv");
    await renderWithClient(<SmartImportScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Pick category for BOLT RIDE 1" }));
    await fireEvent.press(within(await screen.findByTestId("category-sheet")).getByRole("radio", { name: "Shopping" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Set category for all Bolt (3)" }));
    expect(screen.getByText("Nothing left to check.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "All" }));
    expect(screen.getAllByRole("button", { name: "Category Shopping. Change" })).toHaveLength(3);
    await fireEvent.press(screen.getByRole("button", { name: "Add 3 transactions" }));
    await screen.findByTestId("smart-import-result");
    const body = calls.find((c) => c.path === "/api/imports/smart/d-1/commit")!.body as { rows: { categoryId?: string }[] };
    expect(body.rows.map((r) => r.categoryId)).toEqual(["c-shopping", "c-shopping", "c-shopping"]);
  });

  it("edits a row in the editor sheet and sends only the changed fields", async () => {
    const calls = routes({
      "POST /api/imports/smart": { status: 202, body: { id: "d-1", status: "ready" } },
      "GET /api/imports/smart/d-1": { status: 200, body: draft({ rows: [row(0, { description: "CAFE 12", categoryId: "c-shopping" })] }) },
      "POST /api/imports/smart/d-1/commit": { status: 200, body: { imported: 1, duplicates: 0, skipped: 0 } },
    });
    pickFile();
    await renderWithClient(<SmartImportScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Edit CAFE 12" }));
    const editor = await screen.findByTestId("row-editor");
    await fireEvent.changeText(within(editor).getByLabelText("Amount"), "12.50");
    await fireEvent.changeText(within(editor).getByLabelText("Description"), "Cafe Central");
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Cafe Central")).toBeOnTheScreen();
    expect(screen.getByText("Edited")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add 1 transaction" }));
    await screen.findByTestId("smart-import-result");
    expect(calls.find((c) => c.path === "/api/imports/smart/d-1/commit")!.body).toEqual({
      rows: [{ i: 0, include: true, amount: -1250, description: "Cafe Central" }],
    });
  });

  it("explains a failed read and offers the Revolut importer for CSV files", async () => {
    routes({
      "POST /api/imports/smart": { status: 202, body: { id: "d-1", status: "processing" } },
      "GET /api/imports/smart/d-1": {
        status: 200,
        body: draft({ status: "failed", rows: null, fileType: "csv", filename: "export.csv", error: "We couldn't find any transactions in this file.", errorCode: "NOTHING_FOUND" }),
      },
    });
    pickFile("export.csv");
    await renderWithClient(<SmartImportScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
    expect(await screen.findByText("We couldn't read this file.")).toBeOnTheScreen();
    expect(screen.getByText("We couldn't find any transactions in this file.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([{ width: 96, height: 96 }]));
    await fireEvent.press(screen.getByRole("button", { name: "Try another file" }));
    expect(await screen.findByTestId("smart-import-pick")).toBeOnTheScreen();
  });

  it("shows the server's message when the daily limit is reached", async () => {
    routes({
      "POST /api/imports/smart": { status: 429, body: { error: "You've reached today's limit. Try again tomorrow.", code: "RATE_LIMITED" } },
    });
    pickFile();
    await renderWithClient(<SmartImportScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
    expect(await screen.findByText("You've reached today's limit. Try again tomorrow.")).toBeOnTheScreen();
  });
});
