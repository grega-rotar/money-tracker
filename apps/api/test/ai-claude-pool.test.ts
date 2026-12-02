import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClaudePoolProvider } from "../src/ai/claude-pool";
import { aiConfig, aiConfigFromEnv } from "../src/ai/config";
import { aiExtractor } from "../src/ai/extractor";
import { AiError, type AiConfig, type AiRequest } from "../src/ai/provider";
import { createAiQueue } from "../src/ai/queue";

const FAKE = fileURLToPath(new URL("./fixtures/fake-claude-pool.mjs", import.meta.url));
const SECRETS = ["DATABASE_URL", "BETTER_AUTH_SECRET", "BANK_TOKEN_KEY", "SMTP_PASS"];

interface Record_ {
  argv: string[];
  cwd: string;
  env: Record<string, string>;
  envKeys: string[];
  stdin: string;
  files: string[];
}

describe("ClaudePoolProvider (spawn path, fake claude-pool)", () => {
  let root: string;
  let config: AiConfig;
  let recordFile: string;
  const saved: Record<string, string | undefined> = {};

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "mt-ai-test-"));
    recordFile = join(root, "record.json");
    config = aiConfig({ provider: "claude-pool", bin: FAKE, tmpDir: join(root, "runs"), home: join(root, "home") });
    for (const k of SECRETS) {
      saved[k] = process.env[k];
      process.env[k] = `secret-${k}`;
    }
  });
  afterAll(() => {
    for (const k of SECRETS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    rmSync(root, { recursive: true, force: true });
  });

  const logs: string[] = [];
  const provider = (mode: string, cfg: AiConfig = config, onSpawn?: (i: { pid: number; cwd: string }) => void) =>
    new ClaudePoolProvider(cfg, {
      extraEnv: { FAKE_CLAUDE_MODE: mode, FAKE_CLAUDE_RECORD: recordFile },
      log: (l) => logs.push(l),
      onSpawn,
    });
  const request = (over: Partial<AiRequest> = {}): AiRequest => ({
    task: "insights",
    prompt: "Say hi",
    input: {},
    jsonSchema: { type: "object" },
    model: config.model,
    timeoutMs: 20_000,
    ...over,
  });
  const recorded = (): Record_ => JSON.parse(readFileSync(recordFile, "utf8"));
  const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];
  const kindOf = async (p: Promise<unknown>) => {
    try {
      await p;
      return "ok";
    } catch (e) {
      return e instanceof AiError ? e.kind : `other: ${String(e)}`;
    }
  };

  it("passes the locked-down flags and no --bare", async () => {
    const res = await provider("ok").run(request());
    expect(res.json).toEqual({ transactions: [], warnings: ["fake"] });
    expect(res.meta.account).toBe("work");
    expect(res.meta.costUsd).toBe(0.01);
    const { argv } = recorded();
    expect(argv[0]).toBe("-p");
    expect(after(argv, "--output-format")).toBe("json");
    expect(after(argv, "--model")).toBe("sonnet");
    expect(JSON.parse(after(argv, "--json-schema")!)).toEqual({ type: "object" });
    expect(after(argv, "--permission-mode")).toBe("dontAsk");
    for (const f of ["--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands"]) expect(argv).toContain(f);
    expect(after(argv, "--setting-sources")).toBe("project");
    const disallowed = argv.slice(argv.indexOf("--disallowedTools") + 1);
    for (const t of ["Bash", "Write", "Edit", "WebFetch", "WebSearch"]) expect(disallowed).toContain(t);
    expect(argv).not.toContain("--bare");
  });

  it("uses AI_MODEL for extraction", async () => {
    const cfg = { ...aiConfigFromEnv({ AI_PROVIDER: "claude-pool", AI_MODEL: "opus" })!, bin: FAKE, tmpDir: config.tmpDir, home: config.home };
    await aiExtractor(provider("ok", cfg), cfg).extract({
      bytes: new TextEncoder().encode("a,b\nc,d\n"),
      type: "csv",
      categories: [],
      accounts: [],
      base: "EUR",
      today: "2026-12-02",
    });
    expect(after(recorded().argv, "--model")).toBe("opus");
  });

  it("gives a binary extraction Read only, inside its own temp dir, and removes the dir afterwards", async () => {
    await provider("ok").run(
      request({ task: "extract", file: { name: "statement.pdf", bytes: new TextEncoder().encode("%PDF-1.4 fake") } }),
    );
    const r = recorded();
    expect(after(r.argv, "--tools")).toBe("Read");
    expect(after(r.argv, "--allowedTools")).toBe(`Read(/${r.cwd}/**)`);
    expect(after(r.argv, "--add-dir")).toBe(r.cwd);
    expect(r.cwd.startsWith(config.tmpDir)).toBe(true);
    expect(r.files).toEqual(["statement.pdf"]);
    expect(existsSync(r.cwd)).toBe(false);
  });

  it.each(["extract", "insights", "ask"] as const)("gives %s without a file no tools and no --add-dir", async (task) => {
    await provider("ok").run(request({ task }));
    const r = recorded();
    expect(after(r.argv, "--tools")).toBe("");
    expect(r.argv).not.toContain("--add-dir");
    expect(r.argv).not.toContain("--allowedTools");
    expect(r.files).toEqual([]);
  });

  it("sends the prompt on stdin, never in argv, even for a 150 KB CSV", async () => {
    const csv = "2026-11-02,-42.50,EUR,Mercator\n".repeat(5000);
    expect(csv.length).toBeGreaterThan(150_000);
    await provider("ok").run(request({ task: "extract", prompt: csv }));
    const r = recorded();
    expect(r.stdin).toBe(csv);
    expect(Math.max(...r.argv.map((a) => a.length))).toBeLessThan(16 * 1024);
  });

  it("gives the child an allowlisted environment: no secrets, its own HOME, no .env lookup", async () => {
    await provider("ok").run(request());
    const r = recorded();
    for (const k of SECRETS) expect(r.envKeys).not.toContain(k);
    expect(JSON.stringify(r.env)).not.toContain("secret-");
    expect(r.env.HOME).toBe(config.home);
    expect(r.env.CLAUDE_POOL_ENV_FILE).toBe("/dev/null");
    expect(r.env.TMPDIR).toBe(config.tmpDir);
  });

  it.each([
    ["text", "ok"],
    ["garbage", "bad_output"],
    ["is_error", "failed"],
    ["exhausted", "exhausted"],
    ["crash", "failed"],
    ["huge", "bad_output"],
  ])("maps mode %s to %s", async (mode, expected) => {
    expect(await kindOf(provider(mode).run(request()))).toBe(expected);
  });

  it("parses JSON from a fenced block in `result`", async () => {
    expect((await provider("text").run(request())).json).toEqual({ transactions: [], warnings: ["fake"] });
  });

  it("never logs model output or stderr", async () => {
    logs.length = 0;
    await kindOf(provider("crash").run(request()));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/task=insights .*exit=1 error=failed/);
    expect(logs.join("\n")).not.toContain("secret statement");
  });

  it("kills the whole process group on timeout and removes the temp dir", async () => {
    let child: { pid: number; cwd: string } | undefined;
    const t0 = Date.now();
    const kind = await kindOf(
      provider("sleep", { ...config, timeoutMs: 500 }, (i) => (child = i)).run(
        request({ timeoutMs: 500, file: { name: "statement.png", bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) } }),
      ),
    );
    expect(kind).toBe("timeout");
    expect(Date.now() - t0).toBeLessThan(7_000);
    expect(child).toBeDefined();
    expect(() => process.kill(child!.pid, 0)).toThrow();
    expect(() => process.kill(-child!.pid, 0)).toThrow();
    expect(existsSync(child!.cwd)).toBe(false);
  });

  it("reports a missing binary as failed and names CLAUDE_POOL_BIN in the log", async () => {
    logs.length = 0;
    const missing = provider("ok", { ...config, bin: join(root, "no-such-claude-pool") });
    expect(await kindOf(missing.run(request()))).toBe("failed");
    expect(logs.join("\n")).toContain("CLAUDE_POOL_BIN not found");
  });
});

describe("AI config", () => {
  it("is off when AI_PROVIDER is unset or empty", () => {
    expect(aiConfigFromEnv({})).toBeNull();
    expect(aiConfigFromEnv({ AI_PROVIDER: "" })).toBeNull();
  });

  it("rejects an unknown provider and a non-number limit", () => {
    expect(() => aiConfigFromEnv({ AI_PROVIDER: "openai" })).toThrow(/AI_PROVIDER/);
    expect(() => aiConfigFromEnv({ AI_PROVIDER: "mock", AI_LIMIT_ASK_PER_DAY: "lots" })).toThrow(/AI_LIMIT_ASK_PER_DAY/);
  });

  it("has the documented defaults and passes only CLAUDE_POOL_* through", () => {
    const c = aiConfigFromEnv({ AI_PROVIDER: "claude-pool", AI_TMP_DIR: "/tmp/x", CLAUDE_POOL_DIR: "/acc", DATABASE_URL: "x" })!;
    expect(c).toMatchObject({
      bin: "claude-pool",
      model: "sonnet",
      insightsModel: "sonnet",
      fallbackModel: null,
      timeoutMs: 150_000,
      askTimeoutMs: 60_000,
      maxFileMb: 100,
      concurrency: 2,
      home: "/tmp/x/money-ai-home",
      limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 },
      poolEnv: { CLAUDE_POOL_DIR: "/acc" },
    });
  });
});

describe("AI queue", () => {
  it("runs at most `concurrency` at once and refuses beyond the waiters", async () => {
    const q = createAiQueue(1, 1);
    let release!: () => void;
    const first = q.run(() => new Promise<void>((r) => (release = r)));
    const second = q.run(async () => "second");
    expect(q.stats).toEqual({ active: 1, waiting: 1 });
    expect(q.canAccept()).toBe(false);
    await expect(q.run(async () => "third")).rejects.toMatchObject({ kind: "busy" });
    release();
    await first;
    expect(await second).toBe("second");
    expect(q.stats).toEqual({ active: 0, waiting: 0 });
  });
});
