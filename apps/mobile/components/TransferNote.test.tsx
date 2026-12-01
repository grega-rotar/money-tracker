import { render, screen } from "@testing-library/react-native";
import { TransferNote } from "./TransferNote";

describe("TransferNote", () => {
  it("shows Transfer to Revolut USD on the outgoing leg", async () => {
    await render(<TransferNote tx={{ isTransfer: true, amount: -20000, transferAccountName: "Revolut USD" }} />);
    expect(screen.getByText("Transfer to Revolut USD")).toBeOnTheScreen();
  });

  it("shows Transfer from Revolut EUR on the incoming leg", async () => {
    await render(<TransferNote tx={{ isTransfer: true, amount: 23000, transferAccountName: "Revolut EUR" }} />);
    expect(screen.getByText("Transfer from Revolut EUR")).toBeOnTheScreen();
  });

  it("renders nothing for an ordinary transaction", async () => {
    await render(<TransferNote tx={{ isTransfer: false, amount: -540, transferAccountName: null }} />);
    expect(screen.queryByText(/Transfer/)).toBeNull();
  });
});
