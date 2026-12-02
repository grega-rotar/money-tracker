import { screen } from "@testing-library/react-native";
import { mockFetch } from "../test/mock-fetch";
import { expectPushedHeader } from "../test/pushed-header";
import { renderWithClient } from "../test/render";
import CategoriesScreen from "./categories";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

describe("Categories screen header", () => {
  it("renders a title1 header and a 2 px outline divider once scrolled past 8", async () => {
    mockFetch({
      "GET /api/categories": {
        status: 200,
        body: { items: [{ id: "c1", name: "Groceries", icon: "cart", color: "#12B886", isDefault: true }] },
      },
    });
    await renderWithClient(<CategoriesScreen />);
    expect(await screen.findByText("Groceries")).toBeOnTheScreen();
    await expectPushedHeader("Categories");
  });
});
