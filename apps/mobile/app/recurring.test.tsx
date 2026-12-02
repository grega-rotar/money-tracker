import { screen } from "@testing-library/react-native";
import { mockFetch } from "../test/mock-fetch";
import { expectPushedHeader } from "../test/pushed-header";
import { renderWithClient } from "../test/render";
import RecurringScreen from "./recurring";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

describe("Recurring screen", () => {
  it("lists Netflix and Spotify with their next dates and a monthly total", async () => {
    mockFetch({
      "GET /api/recurring": {
        status: 200,
        body: {
          currency: "EUR",
          monthlyTotal: 2498,
          items: [
            { id: "r1", merchant: "netflix", name: "Netflix", amount: 1399, currency: "EUR", dayOfMonth: 3, nextExpected: "2026-12-03" },
            { id: "r2", merchant: "spotify", name: "Spotify", amount: 1099, currency: "EUR", dayOfMonth: 7, nextExpected: "2026-12-07" },
          ],
        },
      },
    });
    await renderWithClient(<RecurringScreen />);
    expect(await screen.findByText("Netflix €13.99 · next 3 Dec")).toBeOnTheScreen();
    expect(screen.getByText("Spotify €10.99 · next 7 Dec")).toBeOnTheScreen();
    expect(screen.getByText("€24.98 per month")).toBeOnTheScreen();
  });

  it("shows an empty state", async () => {
    mockFetch({ "GET /api/recurring": { status: 200, body: { currency: "EUR", monthlyTotal: 0, items: [] } } });
    await renderWithClient(<RecurringScreen />);
    expect(await screen.findByText("No recurring payments found yet")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-sleepy", { includeHiddenElements: true })).toBeTruthy();
  });

  it("renders a title1 header and a 2 px outline divider once scrolled past 8", async () => {
    mockFetch({ "GET /api/recurring": { status: 200, body: { currency: "EUR", monthlyTotal: 0, items: [] } } });
    await renderWithClient(<RecurringScreen />);
    expect(await screen.findByText("No recurring payments found yet")).toBeOnTheScreen();
    await expectPushedHeader("Recurring payments");
  });
});
