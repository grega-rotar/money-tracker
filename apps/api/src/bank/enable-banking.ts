import { importPKCS8, SignJWT } from "jose";
import {
  ConsentExpiredError,
  type BankAccountInfo,
  type BankProvider,
  type BankTransaction,
  type CompletedAuth,
  type Institution,
} from "./provider";

const API = "https://api.enablebanking.com";

interface EbTransaction {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { currency: string; amount: string };
  credit_debit_indicator: "CRDT" | "DBIT";
  status: "BOOK" | "PDNG" | string;
  booking_date?: string | null;
  value_date?: string | null;
  remittance_information?: string[] | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  bank_transaction_code?: { description?: string | null; code?: string | null } | null;
}

/** "-12.50" in a 2-decimal currency → -1250, without floating point. */
function toMinor(amount: string, digits = 2): number {
  const m = amount.trim().match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!m) throw new Error(`Invalid amount ${amount}`);
  const v = Number(m[2]) * 10 ** digits + Number((m[3] ?? "").padEnd(digits, "0").slice(0, digits) || "0");
  return m[1] ? -v : v;
}

/**
 * Enable Banking (https://enablebanking.com/docs/api/reference). Requests are signed with
 * an RS256 JWT whose key id is the application id.
 */
export class EnableBankingProvider implements BankProvider {
  readonly name = "enable_banking";

  constructor(
    private readonly cfg: { appId: string; privateKeyPem: string; fetch?: typeof fetch },
  ) {}

  private async token(): Promise<string> {
    const key = await importPKCS8(this.cfg.privateKeyPem, "RS256");
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 })
      .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: this.cfg.appId })
      .sign(key);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await (this.cfg.fetch ?? fetch)(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await this.token()}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) {
      if (/EXPIRED_SESSION|SESSION_DOES_NOT_EXIST|consent.*expired/i.test(text) || res.status === 401) {
        throw new ConsentExpiredError(text);
      }
      throw new Error(`Enable Banking ${method} ${path} failed: ${res.status} ${text}`);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  async listInstitutions(country: string): Promise<Institution[]> {
    const r = await this.call<{ aspsps: { name: string; country: string; logo?: string }[] }>(
      "GET",
      `/aspsps?country=${encodeURIComponent(country)}`,
    );
    return r.aspsps.map((a) => ({ id: `${a.country}:${a.name}`, name: a.name, logo: a.logo ?? null }));
  }

  async startAuth(input: { institutionId: string; state: string; redirectUrl: string; validUntil: Date }) {
    const [country, ...rest] = input.institutionId.split(":");
    const r = await this.call<{ url: string }>("POST", "/auth", {
      access: { valid_until: input.validUntil.toISOString() },
      aspsp: { name: rest.join(":"), country },
      state: input.state,
      redirect_url: input.redirectUrl,
      psu_type: "personal",
    });
    return { url: r.url };
  }

  async completeAuth(code: string): Promise<CompletedAuth> {
    const r = await this.call<{
      session_id: string;
      access: { valid_until: string };
      accounts: { uid: string; currency: string; name?: string | null }[];
    }>("POST", "/sessions", { code });
    return {
      sessionId: r.session_id,
      validUntil: new Date(r.access.valid_until),
      accounts: r.accounts.map((a) => ({ uid: a.uid, currency: a.currency, name: a.name ?? null })),
    };
  }

  async listAccounts(sessionId: string): Promise<BankAccountInfo[]> {
    const r = await this.call<{ accounts: { uid: string; currency: string; name?: string | null }[] }>(
      "GET",
      `/sessions/${encodeURIComponent(sessionId)}`,
    );
    return r.accounts.map((a) => ({ uid: a.uid, currency: a.currency, name: a.name ?? null }));
  }

  async fetchTransactions(_sessionId: string, accountUid: string, dateFrom: string): Promise<BankTransaction[]> {
    const out: BankTransaction[] = [];
    let continuation: string | undefined;
    do {
      const q = new URLSearchParams({ date_from: dateFrom, ...(continuation ? { continuation_key: continuation } : {}) });
      const r = await this.call<{ transactions: EbTransaction[]; continuation_key?: string | null }>(
        "GET",
        `/accounts/${encodeURIComponent(accountUid)}/transactions?${q}`,
      );
      for (const t of r.transactions) {
        const magnitude = Math.abs(toMinor(t.transaction_amount.amount));
        const signed = t.credit_debit_indicator === "DBIT" ? -magnitude : magnitude;
        const counterpart = signed < 0 ? t.creditor?.name : t.debtor?.name;
        const code = `${t.bank_transaction_code?.code ?? ""} ${t.bank_transaction_code?.description ?? ""}`;
        out.push({
          id: t.entry_reference ?? t.transaction_id ?? `${t.booking_date}|${t.transaction_amount.amount}|${counterpart}`,
          bookingDate: (t.booking_date ?? t.value_date ?? "").slice(0, 10),
          amountMinor: signed,
          currency: t.transaction_amount.currency,
          description: counterpart || t.remittance_information?.join(" ") || "Bank transaction",
          status: t.status === "BOOK" ? "booked" : "pending",
          isExchange: /exchange/i.test(code),
        });
      }
      continuation = r.continuation_key ?? undefined;
    } while (continuation);
    return out;
  }

  async revoke(sessionId: string): Promise<void> {
    await this.call("DELETE", `/sessions/${encodeURIComponent(sessionId)}`);
  }
}
