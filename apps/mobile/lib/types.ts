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

/* ------------------------------------------------------------------ */
/* AI: status, Smart import, Insights (API contract in docs/design/smart-import.md) */
/* ------------------------------------------------------------------ */

export interface AiStatus {
  enabled: boolean;
  consented: boolean;
  limits: { importsPerDay: number; asksPerDay: number; refreshesPerDay: number };
}

export type SmartImportStatus = "processing" | "ready" | "failed" | "committed";

export interface SmartImportRow {
  i: number;
  date: string;
  /** Minor units, signed. */
  amount: number;
  currency: string;
  description: string;
  merchant: string | null;
  accountId: string | null;
  categoryId: string | null;
  categorySource: "rule" | "ai" | null;
  /** 0..1 (1 for the Revolut fast path). */
  confidence: number;
  isTransfer: boolean;
  transferMatchId: string | null;
  duplicate: "exact" | "likely" | null;
  duplicateOfId: string | null;
  include: boolean;
}

export interface SmartImportDraft {
  id: string;
  status: SmartImportStatus;
  filename: string;
  fileType: string;
  document: {
    kind: string | null;
    institution: string | null;
    accountLabel: string | null;
    currency: string | null;
    periodFrom: string | null;
    periodTo: string | null;
  } | null;
  rows: SmartImportRow[] | null;
  skipped: number;
  warnings: string[];
  error: string | null;
  errorCode: string | null;
  result: { imported: number; duplicates: number; skipped: number } | null;
  createdAt: string;
  expiresAt: string;
}

export interface SmartImportEdit {
  i: number;
  include?: boolean;
  accountId?: string;
  date?: string;
  amount?: number;
  description?: string;
  categoryId?: string | null;
  isTransfer?: boolean;
  learn?: boolean;
}

export interface Insights {
  headline: string;
  summary: string;
  changes: { category: string; direction: "up" | "down"; text: string }[];
  unusual: { merchant: string; text: string }[];
  subscriptions: { name: string; text: string }[];
  budgetRisks: { category: string; level: "watch" | "over"; text: string }[];
  tips: { title: string; text: string; category: string | null }[];
}

export type InsightsResponse =
  | { status: "empty"; month: string }
  | { status: "pending"; month: string }
  | { status: "failed"; month: string; error: string; errorCode: string }
  | { status: "ready"; month: string; insights: Insights; generatedAt: string; stale: boolean };

export interface AskAnswer {
  answer: string;
  categories: { id: string; name: string; color: string }[];
}

/** `GET /api/streak` */
export interface Streak {
  current: number;
  todayLogged: boolean;
  /** Local "YYYY-MM-DD" */
  today: string;
  /** The last 7 local days, oldest first, ending today. */
  days: { date: string; logged: boolean }[];
}
