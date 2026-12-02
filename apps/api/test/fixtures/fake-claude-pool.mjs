#!/usr/bin/env node
// Test stand-in for claude-pool. Records how it was called, then behaves as
// FAKE_CLAUDE_MODE says. Never contacts anything.
import { readdirSync, writeFileSync } from "node:fs";

const mode = process.env.FAKE_CLAUDE_MODE ?? "ok";
const answer = { transactions: [], warnings: ["fake"] };

let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (stdin += d));
process.stdin.on("end", () => {
  if (process.env.FAKE_CLAUDE_RECORD) {
    writeFileSync(
      process.env.FAKE_CLAUDE_RECORD,
      JSON.stringify({
        argv: process.argv.slice(2),
        cwd: process.cwd(),
        env: process.env,
        envKeys: Object.keys(process.env),
        stdin,
        files: readdirSync(process.cwd()),
        pid: process.pid,
      }),
    );
  }
  const envelope = (extra) =>
    JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "", total_cost_usd: 0.01, pool_account: "work", ...extra });
  switch (mode) {
    case "ok":
      process.stdout.write(envelope({ structured_output: answer }));
      break;
    case "text":
      process.stdout.write(envelope({ result: "Here it is:\n```json\n" + JSON.stringify(answer) + "\n```" }));
      break;
    case "garbage":
      process.stdout.write("not json");
      break;
    case "is_error":
      process.stdout.write(JSON.stringify({ type: "result", is_error: true, subtype: "error_during_execution" }));
      break;
    case "exhausted":
      process.exit(75);
      break;
    case "crash":
      process.stderr.write("secret statement text that must never be logged\n");
      process.exit(1);
      break;
    case "sleep":
      setTimeout(() => process.stdout.write(envelope({ structured_output: answer })), 30_000);
      break;
    case "huge":
      process.stdout.write("x".repeat(3 * 1024 * 1024));
      break;
  }
});
