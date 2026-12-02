/** Open-banking provider behind one interface (PRD FR-10), so it can be swapped. */

export interface Institution {
  id: string;
  name: string;
  logo: string | null;
}

export interface BankAccountInfo {
  /** Provider's id for the account. */
  uid: string;
  currency: string;
  name: string | null;
}

export interface CompletedAuth {
  sessionId: string;
  /** When the consent ends (at most 180 days). */
  validUntil: Date;
  accounts: BankAccountInfo[];
}

export interface BankTransaction {
  /** Provider's stable id for the transaction. */
  id: string;
  bookingDate: string;
  /** Signed minor units. */
  amountMinor: number;
  currency: string;
  description: string;
  status: "booked" | "pending";
  /** Revolut internal exchange between own pockets. */
  isExchange: boolean;
}

/** The provider says the consent is no longer valid; the connection must be renewed. */
export class ConsentExpiredError extends Error {
  override name = "ConsentExpiredError";
}

export interface BankProvider {
  readonly name: string;
  listInstitutions(country: string): Promise<Institution[]>;
  /** Returns the URL that sends the user to the bank's consent page. */
  startAuth(input: { institutionId: string; state: string; redirectUrl: string; validUntil: Date }): Promise<{ url: string }>;
  completeAuth(code: string): Promise<CompletedAuth>;
  listAccounts(sessionId: string): Promise<BankAccountInfo[]>;
  /** Throws ConsentExpiredError when the consent ended. */
  fetchTransactions(sessionId: string, accountUid: string, dateFrom: string): Promise<BankTransaction[]>;
  revoke(sessionId: string): Promise<void>;
}

/** Consent length requested from the bank: the PSD2 maximum. */
export const CONSENT_DAYS = 180;
