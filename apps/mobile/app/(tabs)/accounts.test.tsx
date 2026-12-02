import { screen, within } from "@testing-library/react-native";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import AccountsScreen from "./accounts";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

// The seed's accounts as GET /api/accounts returns them.
const ACCOUNTS = [
  { id: "a1", name: "Revolut EUR", currency: "EUR", openingBalance: 100000, balance: 129645, bankConnectionId: null },
  { id: "a2", name: "Revolut USD", currency: "USD", openingBalance: 0, balance: 10001, bankConnectionId: null },
  { id: "a3", name: "Cash", currency: "EUR", openingBalance: 10000, balance: 8800, bankConnectionId: null },
];

describe("Accounts tab", () => {
  it("lists Revolut EUR, Revolut USD and Cash in that order, each balance in its own currency", async () => {
    mockFetch({ "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } } });
    await renderWithClient(<AccountsScreen />);
    const rows = await screen.findAllByTestId("account-row");
    expect(rows.map((r) => within(r).getByTestId("account-name").props.children)).toEqual([
      "Revolut EUR",
      "Revolut USD",
      "Cash",
    ]);
    expect(within(rows[0]!).getByText("€1,296.45")).toBeOnTheScreen();
    expect(within(rows[1]!).getByText("US$100.01")).toBeOnTheScreen();
    expect(within(rows[2]!).getByText("€88.00")).toBeOnTheScreen();
  });

  it("shows an empty state with Add account", async () => {
    mockFetch({ "GET /api/accounts": { status: 200, body: { items: [] } } });
    await renderWithClient(<AccountsScreen />);
    expect(await screen.findByText("No accounts yet")).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: "Add account" }).length).toBeGreaterThan(0);
    expect(screen.getByTestId("clink-sleepy", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows Clink oops and Couldn't load accounts. on a load error", async () => {
    mockFetch({ "GET /api/accounts": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<AccountsScreen />);
    expect(await screen.findByText("Couldn't load accounts.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeOnTheScreen();
  });
});
