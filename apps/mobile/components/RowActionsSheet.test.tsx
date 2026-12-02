import { fireEvent, render, screen } from "@testing-library/react-native";
import { anaNovember } from "../test/ana-november";
import { RowActionsSheet } from "./RowActionsSheet";

const marketStall = anaNovember().find((t) => t.description === "Market stall")!;
const handlers = () => ({ onClose: jest.fn(), onEdit: jest.fn(), onChangeCategory: jest.fn(), onDelete: jest.fn() });

describe("RowActionsSheet", () => {
  it("is titled with the description on one line and offers Edit, Change category and Delete", async () => {
    const h = handlers();
    await render(<RowActionsSheet tx={marketStall} {...h} />);
    expect(screen.getByTestId("row-actions")).toBeOnTheScreen();
    const title = screen.getByRole("header");
    expect(title).toHaveTextContent("Market stall");
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.ellipsizeMode).toBe("tail");

    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    expect(h.onEdit).toHaveBeenCalledWith(marketStall);
    await fireEvent.press(screen.getByRole("button", { name: "Change category" }));
    expect(h.onChangeCategory).toHaveBeenCalledWith(marketStall);
    await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
    expect(h.onDelete).toHaveBeenCalledWith(marketStall);
  });

  it("renders no Delete for a bank row", async () => {
    await render(<RowActionsSheet tx={{ ...marketStall, source: "bank" }} {...handlers()} />);
    expect(screen.getByRole("button", { name: "Edit" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Change category" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("is not shown without a transaction", async () => {
    await render(<RowActionsSheet tx={null} {...handlers()} />);
    expect(screen.queryByTestId("row-actions")).toBeNull();
  });
});
