import type { Transaction } from "../lib/types";
import { Body } from "./ui";

/** "Transfer to Revolut USD" / "Transfer from Revolut EUR" on a transfer leg's sheet. */
export function TransferNote({ tx }: { tx: Pick<Transaction, "isTransfer" | "amount" | "transferAccountName"> }) {
  if (!tx.isTransfer) return null;
  const other = tx.transferAccountName ?? "another account";
  return <Body>{tx.amount < 0 ? `Transfer to ${other}` : `Transfer from ${other}`}</Body>;
}
