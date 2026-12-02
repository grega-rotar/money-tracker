import { screen } from "@testing-library/react-native";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import TransactionsScreen from "./transactions";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const hidden = { includeHiddenElements: true } as const;
const size = (id: string) => screen.getByTestId(id, hidden).props.style;
const base = {
  "GET /api/categories": { status: 200, body: { items: [] } },
  "GET /api/accounts": { status: 200, body: { items: [] } },
  "GET /api/bank/connections": { status: 200, body: { items: [] } },
};
const EMPTY = { status: 200, body: { items: [], nextCursor: null } };

describe("Transactions tab states", () => {
  it("an empty month shows Clink sleepy 160", async () => {
    mockParams = { month: "2026-10" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("No transactions in October 2026")).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 160, height: 160 }]));
  });

  it("a search with no results shows Clink sleepy 120 and Clear search", async () => {
    mockParams = { month: "2026-11", q: "zzzz" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText('No transactions match "zzzz"')).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
    // The search field has its own clear icon with the same label; this is the EmptyState action.
    expect(screen.getByText("Clear search")).toBeOnTheScreen();
  });

  it("a filter with no results shows Clink sleepy 120", async () => {
    mockParams = { month: "2026-11", category: "c-groceries" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("No transactions match these filters")).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
  });

  it("a load error shows Clink oops 96 and Couldn't load transactions.", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({ ...base, "GET /api/transactions": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("Couldn't load transactions.")).toBeOnTheScreen();
    expect(size("clink-oops")).toEqual(expect.arrayContaining([{ width: 96, height: 96 }]));
    expect(screen.getByRole("button", { name: "Retry" })).toBeOnTheScreen();
  });
});
