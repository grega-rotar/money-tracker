import { eq } from "drizzle-orm";
import { accounts, bankConnections } from "../../src/db/schema";
import { jsonRequest, type SeededEnv } from "./seeded";

/** Connects Revolut for the signed-in user through the real start + callback routes. */
export async function connectRevolut(e: SeededEnv, cookie: string) {
  const res = await jsonRequest(e.app, "POST", "/api/bank/connections", cookie, { institutionId: "SI:Revolut" });
  const state = new URL((await res.json()).authUrl).searchParams.get("state")!;
  await e.app.request(`/api/bank/callback?code=ok-code&state=${state}`, { redirect: "manual" });
  const [conn] = await e.t.db.select().from(bankConnections).where(eq(bankConnections.state, state));
  const accs = await e.t.db.select().from(accounts).where(eq(accounts.bankConnectionId, conn!.id));
  return {
    connection: conn!,
    eurAccount: accs.find((a) => a.currency === "EUR")!,
    usdAccount: accs.find((a) => a.currency === "USD")!,
  };
}
