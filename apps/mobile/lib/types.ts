export interface Account {
  id: string;
  name: string;
  currency: string;
  openingBalance: number;
  balance: number;
  bankConnectionId: string | null;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  accountName: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  categorySource: string | null;
  source: "manual" | "csv" | "bank";
  isTransfer: boolean;
  transferPairId: string | null;
  transferAccountName: string | null;
  note: string | null;
  /** Amount in the user's base currency; null when the transaction is already in it. */
  baseAmount?: number | null;
  baseCurrency?: string;
}
