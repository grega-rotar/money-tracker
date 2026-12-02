import { parseRevolutCsv, RevolutCsvError, selectImportable, withDedupeKeys } from "@money/core/revolut-csv";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Db } from "../db/client";
import { imports } from "../db/schema";
import { isUuid, notFound, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { TransactionsRepo } from "../repos/transactions";
import type { Categoriser } from "../services/categoriser";
import type { RecurringService } from "../services/recurring";
import type { AuthEnv } from "../types";

const MAX_FILE = 100 * 1024 * 1024;
const TOO_LARGE = { error: "File is larger than 100 MB" };

export function importRoutes(
  db: Db,
  txRepo: TransactionsRepo,
  accountsRepo: AccountsRepo,
  categoriser: Categoriser,
  recurring: RecurringService,
) {
  return new Hono<AuthEnv>().post(
    "/imports/revolut-csv",
    // Stop reading early; the multipart envelope gets a little room on top of the file.
    bodyLimit({ maxSize: MAX_FILE + 64 * 1024, onError: (c) => c.json(TOO_LARGE, 413) }),
    async (c) => {
      const userId = c.var.user.id;
      const form = await c.req.parseBody();
      const accountId = form.accountId;
      const account = isUuid(accountId) ? await accountsRepo.get(userId, accountId) : null;
      if (!account) return notFound(c);
      const file = form.file;
      if (!(file instanceof File)) return unprocessable(c, "Choose a CSV file");
      if (file.size > MAX_FILE) return c.json(TOO_LARGE, 413);

      let parsed;
      try {
        parsed = selectImportable(parseRevolutCsv(await file.text()));
      } catch (e) {
        if (e instanceof RevolutCsvError) return unprocessable(c, e.message);
        throw e;
      }

      // All or nothing: one row in another currency rejects the whole file.
      const foreign = parsed.rows.find((r) => r.currency !== account.currency);
      if (foreign) {
        return unprocessable(
          c,
          `File contains ${foreign.currency} rows but account ${account.name} is ${account.currency}. ` +
            "Pick the matching account or split the file.",
        );
      }

      const categoryOf = await categoriser.forUser(userId);
      const rows = withDedupeKeys(account.id, parsed.rows).map((r) => {
        const categoryId = r.isTransfer ? null : categoryOf(r.description);
        return {
          accountId: account.id,
          date: r.completedDate,
          amount: r.amountMinor,
          currency: r.currency,
          description: r.description,
          categoryId,
          categorySource: categoryId ? "rule" : null,
          source: "csv" as const,
          isTransfer: r.isTransfer,
          dedupeKey: r.dedupeKey,
        };
      });
      const imported = await txRepo.insertDeduped(userId, rows);
      const result = { imported, duplicates: rows.length - imported, skipped: parsed.skipped };
      await db.insert(imports).values({ userId, accountId: account.id, filename: file.name || "statement.csv", ...result });
      if (imported) await recurring.refresh(userId);
      return c.json(result);
    },
  );
}
