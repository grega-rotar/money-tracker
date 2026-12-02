// The no-raw-hex design rule (PRD playful redesign FR-1), run through the real root
// ESLint config. ESLint loads `eslint.config.mjs` with a dynamic import, which Jest's VM
// does not support, so the CLI runs in a child process and lints a snippet via stdin.
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");
const ESLINT = path.join(ROOT, "node_modules/eslint/bin/eslint.js");
const MESSAGE = "Use a colour token from lib/theme.ts";

interface LintResult {
  messages: { ruleId: string | null; message: string; severity: number }[];
}

function lint(file: string, code: string): LintResult["messages"] {
  let out: string;
  try {
    out = execFileSync(process.execPath, [ESLINT, "--format", "json", "--stdin", "--stdin-filename", file], {
      cwd: ROOT,
      input: code,
      encoding: "utf8",
    });
  } catch (e) {
    // ESLint exits 1 when it reports errors; the JSON is still on stdout.
    out = (e as { stdout: string }).stdout;
  }
  return (JSON.parse(out) as LintResult[])[0]!.messages;
}

const hexErrors = (file: string, code: string) =>
  lint(file, code).filter((m) => m.ruleId === "no-restricted-syntax" && m.severity === 2);

const LINE = 'export const x = "#123456";\n';

describe("no-raw-hex lint rule", () => {
  it.each([
    "apps/mobile/app/(tabs)/index.tsx",
    "apps/mobile/components/ui.tsx",
    "apps/mobile/lib/tokens.ts",
  ])("rejects a hex literal in %s", (file) => {
    expect(hexErrors(file, LINE).map((m) => m.message)).toEqual([MESSAGE]);
  });

  it("rejects 3, 4 and 8 digit hex too", () => {
    const code = 'export const a = "#fff";\nexport const b = "#ffff";\nexport const c = "#11223344";\n';
    expect(hexErrors("apps/mobile/components/ui.tsx", code)).toHaveLength(3);
  });

  it.each([
    "apps/mobile/lib/theme.ts",
    "apps/mobile/components/brand/Logo.tsx",
    "apps/mobile/components/TransactionRow.test.tsx",
    "apps/mobile/lib/theme.test.ts",
  ])("allows a hex literal in %s", (file) => {
    expect(hexErrors(file, LINE)).toEqual([]);
  });

  it("allows non-colour strings that start with #", () => {
    expect(hexErrors("apps/mobile/components/ui.tsx", 'export const x = "#tag";\n')).toEqual([]);
  });
});
