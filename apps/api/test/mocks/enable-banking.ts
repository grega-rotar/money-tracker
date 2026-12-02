import {
  ConsentExpiredError,
  type BankAccountInfo,
  type BankProvider,
  type BankTransaction,
  type CompletedAuth,
  type Institution,
} from "../../src/bank/provider";

const DAY = 86_400_000;

const BOOKED: [string, number, string][] = [
  ["2026-11-02", -4250, "Mercator"],
  ["2026-11-03", -1399, "Netflix"],
  ["2026-11-04", -6000, "OMV"],
  ["2026-11-06", -4800, "Restavracija Pri Lojzetu"],
  ["2026-11-09", -2510, "Spar"],
  ["2026-11-12", -6140, "Lidl"],
  ["2026-11-14", -540, "Starbucks"],
  ["2026-11-18", -1430, "Uber"],
  ["2026-11-21", -2260, "Bolt Food"],
  ["2026-11-23", -20000, "Exchanged to USD"],
];
const PENDING: [string, number, string][] = [
  ["2026-11-29", -840, "Bolt"],
  ["2026-11-30", -1250, "Wolt"],
];
const LATER: [string, number, string][] = [
  ["2026-11-25", -3300, "Hofer"],
  ["2026-11-26", -999, "Spotify"],
  ["2026-11-27", -1520, "Petrol"],
];

/**
 * Enable Banking stand-in (PRD §12): Revolut (SI) with two accounts. The first
 * transactions call returns 12 rows (10 booked, 2 pending); after advance() it returns
 * those plus 3 new booked rows; after expire() every call fails with consent expired.
 * Every call is recorded in `calls`.
 */
export class MockEnableBanking implements BankProvider {
  readonly name = "enable_banking";
  readonly calls: { method: string; args: unknown[] }[] = [];
  readonly revoked: string[] = [];
  /** Session ids handed out by completeAuth, oldest first. */
  readonly sessionIds: string[] = [];
  private advanced = false;
  private expired = false;
  private sessions = 0;

  constructor(
    private readonly opts: { authBaseUrl?: string; validDays?: number; now?: () => number; fetchDelayMs?: number } = {},
  ) {}

  advance() {
    this.advanced = true;
  }

  expire() {
    this.expired = true;
  }

  callsTo(method: string) {
    return this.calls.filter((c) => c.method === method);
  }

  async listInstitutions(country: string): Promise<Institution[]> {
    this.calls.push({ method: "listInstitutions", args: [country] });
    return country === "SI" ? [{ id: "SI:Revolut", name: "Revolut", logo: "https://enablebanking.com/brands/SI/Revolut/" }] : [];
  }

  async startAuth(input: { institutionId: string; state: string; redirectUrl: string; validUntil: Date }) {
    this.calls.push({ method: "startAuth", args: [input] });
    // The mock "bank" approves at once and sends the user straight back.
    const base = this.opts.authBaseUrl ?? "https://mock-bank.example.test/auth";
    const url = new URL(base);
    url.searchParams.set("code", "ok-code");
    url.searchParams.set("state", input.state);
    return { url: url.toString() };
  }

  async completeAuth(code: string): Promise<CompletedAuth> {
    this.calls.push({ method: "completeAuth", args: [code] });
    if (code !== "ok-code") throw new Error("Invalid authorisation code");
    this.sessions += 1;
    const now = this.opts.now?.() ?? Date.now();
    const sessionId = `mock-session-${this.sessions}-a1b2c3d4e5f6`;
    this.sessionIds.push(sessionId);
    return {
      sessionId,
      validUntil: new Date(now + (this.opts.validDays ?? 180) * DAY),
      accounts: await this.listAccounts("new"),
    };
  }

  async listAccounts(sessionId: string): Promise<BankAccountInfo[]> {
    this.calls.push({ method: "listAccounts", args: [sessionId] });
    return [
      { uid: "rev-eur", currency: "EUR", name: "Revolut" },
      { uid: "rev-usd", currency: "USD", name: "Revolut" },
    ];
  }

  async fetchTransactions(sessionId: string, accountUid: string, dateFrom: string): Promise<BankTransaction[]> {
    this.calls.push({ method: "fetchTransactions", args: [sessionId, accountUid, dateFrom] });
    if (this.opts.fetchDelayMs) await new Promise((r) => setTimeout(r, this.opts.fetchDelayMs));
    if (this.expired) throw new ConsentExpiredError("Consent expired");
    if (accountUid !== "rev-eur") return [];
    const rows = (list: [string, number, string][], status: "booked" | "pending", prefix: string) =>
      list.map(([date, amount, description], i) => ({
        id: `${prefix}-${i}`,
        bookingDate: date,
        amountMinor: amount,
        currency: "EUR",
        description,
        status,
        isExchange: description.startsWith("Exchanged"),
      }));
    return [
      ...rows(BOOKED, "booked", "b"),
      ...rows(PENDING, "pending", "p"),
      ...(this.advanced ? rows(LATER, "booked", "n") : []),
    ];
  }

  async revoke(sessionId: string): Promise<void> {
    this.calls.push({ method: "revoke", args: [sessionId] });
    this.revoked.push(sessionId);
  }
}
