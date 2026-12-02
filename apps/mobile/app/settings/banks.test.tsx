import { screen } from "@testing-library/react-native";
import { mockFetch } from "../../test/mock-fetch";
import { expectPushedHeader } from "../../test/pushed-header";
import { renderWithClient } from "../../test/render";
import BanksScreen from "./banks";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const conn = (id: string, status: string, validUntil: string | null) => ({
  id,
  institutionId: "SI:Revolut",
  institutionName: "Revolut",
  status,
  validUntil,
  lastSyncedAt: null,
});

describe("Banks screen", () => {
  it("shows each connection's status badge", async () => {
    mockFetch({
      "GET /api/bank/connections": {
        status: 200,
        body: {
          items: [
            conn("b1", "active", "2027-05-30T10:00:00.000Z"),
            conn("b2", "expired", "2026-10-01T10:00:00.000Z"),
            conn("b3", "failed", null),
          ],
        },
      },
    });
    await renderWithClient(<BanksScreen />);
    expect(await screen.findByText("Active · renews by 30 May 2027")).toBeOnTheScreen();
    expect(screen.getByText("Expired · Reconnect")).toBeOnTheScreen();
    expect(screen.getByText("Failed · Try again")).toBeOnTheScreen();
  });

  it("offers Connect a bank when there are none", async () => {
    mockFetch({ "GET /api/bank/connections": { status: 200, body: { items: [] } } });
    await renderWithClient(<BanksScreen />);
    expect(await screen.findByText("No banks connected")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Connect a bank" })).toBeOnTheScreen();
    expect(screen.getByTestId("clink-sleepy", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows Clink oops and Couldn't load bank connections. on a load error", async () => {
    mockFetch({ "GET /api/bank/connections": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<BanksScreen />);
    expect(await screen.findByText("Couldn't load bank connections.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", { includeHiddenElements: true })).toBeTruthy();
  });

  it("renders a title1 header and a 2 px outline divider once scrolled past 8", async () => {
    mockFetch({ "GET /api/bank/connections": { status: 200, body: { items: [] } } });
    await renderWithClient(<BanksScreen />);
    expect(await screen.findByRole("header", { name: "Banks" })).toBeOnTheScreen();
    await expectPushedHeader("Banks");
  });
});
