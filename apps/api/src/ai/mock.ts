import { formatMoney, formatMonth, type InsightPayload } from "@money/core";
import { AiError, type AiErrorKind, type AiProvider, type AiRequest, type AiResult } from "./provider";

/** What AiExtractor passes as `input` for an extract request. */
export interface ExtractInput {
  /** CSV or other text; absent for binary files. */
  text?: string;
  fileType: string;
  categories: string[];
  accounts: { name: string; currency: string }[];
  base: string;
  today: string;
}

/** What AiAnalyst passes as `input`. */
export interface AnalystInput {
  payload: InsightPayload;
  question?: string;
}

type Planned = { kind: "fail"; error: AiErrorKind } | { kind: "respond"; json: unknown };

/**
 * Deterministic stand-in for Claude, used by tests and AI_PROVIDER=mock. It reads the
 * structured `input`, never the prompt.
 *
 * Text extraction understands a generic CSV fixture format, one row per line:
 *   YYYY-MM-DD,amount,currency,description[,category]
 * plus an optional "# institution: <name>" line. A binary file gives one fixed receipt.
 */
export class MockAiProvider implements AiProvider {
  readonly name = "mock" as const;
  readonly calls: AiRequest[] = [];
  private planned: Planned[] = [];

  constructor(private readonly opts: { delayMs?: number } = {}) {}

  /** The next run throws AiError(kind). Calls queue up. */
  failNext(kind: AiErrorKind): this {
    this.planned.push({ kind: "fail", error: kind });
    return this;
  }

  /** The next run returns `json` as the model's (untrusted) output. Calls queue up. */
  respondNext(json: unknown): this {
    this.planned.push({ kind: "respond", json });
    return this;
  }

  async run(req: AiRequest): Promise<AiResult> {
    this.calls.push(req);
    if (this.opts.delayMs) await new Promise((r) => setTimeout(r, this.opts.delayMs));
    const plan = this.planned.shift();
    if (plan?.kind === "fail") throw new AiError(plan.error, `mock ${plan.error}`);
    const json = plan?.kind === "respond" ? plan.json : this.answer(req);
    return { json, meta: { durationMs: this.opts.delayMs ?? 0, account: "mock" } };
  }

  private answer(req: AiRequest): unknown {
    switch (req.task) {
      case "extract":
        return mockExtraction(req.input as ExtractInput);
      case "insights":
        return mockInsights((req.input as AnalystInput).payload);
      case "ask":
        return mockAsk((req.input as AnalystInput).payload);
    }
  }
}

export function mockExtraction(input: ExtractInput) {
  const document = {
    kind: "bank_statement",
    institution: null as string | null,
    accountLabel: null,
    currency: null as string | null,
    periodFrom: null,
    periodTo: null,
  };
  if (input.text === undefined) {
    return {
      document: { ...document, kind: "receipt", institution: "Lidl", currency: input.base },
      transactions: [
        {
          date: input.today,
          amount: "-23.40",
          currency: input.base,
          description: "LIDL SLOVENIJA",
          merchant: "Lidl",
          category: "Groceries",
          isTransfer: false,
          pending: false,
          confidence: 0.92,
        },
      ],
      warnings: [],
    };
  }
  const transactions = [];
  for (const line of input.text.split(/\r?\n/)) {
    const inst = line.match(/^#\s*institution:\s*(.+)$/i);
    if (inst) {
      document.institution = inst[1]!.trim();
      continue;
    }
    const [date, amount, currency, description, category] = line.split(",").map((s) => s.trim());
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    transactions.push({
      date,
      amount: amount ?? "",
      currency: currency ?? "",
      description: description ?? "",
      merchant: null,
      category: category || null,
      isTransfer: false,
      pending: false,
      confidence: 0.9,
    });
  }
  document.currency = transactions[0]?.currency ?? null;
  return { document, transactions, warnings: [] };
}

export function mockInsights(p: InsightPayload) {
  const top = p.categories[0]?.name ?? "Spending";
  const change = [...p.categories]
    .map((c) => ({ c, delta: c.spent - c.prevSpent }))
    .filter((x) => x.delta > 0)
    .sort((a, b) => b.delta - a.delta)[0];
  return {
    headline: `${top} was your biggest spend`,
    summary: `You spent ${formatMoney(p.totals.spent, p.currency)} in ${formatMonth(p.month)}.`,
    changes: change ? [{ category: change.c.name, direction: "up", text: `${change.c.name} went up.` }] : [],
    unusual: p.newMerchants[0] ? [{ merchant: p.newMerchants[0].name, text: "A new place this month." }] : [],
    subscriptions: p.recurring[0] ? [{ name: p.recurring[0].name, text: "Check you still use it." }] : [],
    budgetRisks: [],
    tips: [
      { title: "Plan the big one", text: `Look at ${top} first.`, category: p.categories[0]?.name ?? null },
      { title: "Set a budget", text: "A budget makes the month easier to follow.", category: null },
      { title: "Review subscriptions", text: "Cancel what you no longer use.", category: null },
    ],
  };
}

export function mockAsk(p: InsightPayload) {
  const top = p.categories[0];
  if (!top) return { answer: `There is no spending in ${formatMonth(p.month)} yet.`, categories: [] };
  return {
    answer: `You spent ${formatMoney(top.spent, p.currency)} on ${top.name} in ${formatMonth(p.month)}.`,
    categories: [top.name],
  };
}
