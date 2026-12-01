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

export interface CategoryTotal {
  categoryId: string | null;
  name: string;
  color: string | null;
  amount: number;
}

export interface Summary {
  month: string;
  currency: string;
  income: number;
  spent: number;
  net: number;
  byCategory: CategoryTotal[];
  trend: { month: string; income: number; spent: number }[];
  hasTransactions: boolean;
}

export interface BudgetLine {
  categoryId: string;
  name: string;
  color: string;
  fromMonth: string;
  budget: number;
  spent: number;
  remaining: number;
  percent: number;
  status: "ok" | "warning" | "over";
}

export interface BankConnection {
  id: string;
  institutionId: string;
  institutionName: string;
  status: "pending" | "active" | "expired" | "failed" | "revoked";
  validUntil: string | null;
  lastSyncedAt: string | null;
}
