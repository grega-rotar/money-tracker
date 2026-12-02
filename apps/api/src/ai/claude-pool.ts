import { spawn } from "node:child_process";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { extractJsonObject } from "@money/core";
import { AiError, type AiConfig, type AiErrorKind, type AiProvider, type AiRequest, type AiResult } from "./provider";

const STDOUT_MAX = 2 * 1024 * 1024;
const STDERR_KEEP = 4 * 1024;
const KILL_GRACE_MS = 5_000;
/** claude-pool's exit code when every account is at its limit. */
export const EXIT_EXHAUSTED = 75;

/** Tools the model never gets, whatever else is configured. */
export const DISALLOWED_TOOLS = [
  "Bash",
  "Edit",
  "Write",
  "NotebookEdit",
  "WebFetch",
  "WebSearch",
  "Task",
  "Glob",
  "Grep",
  "TodoWrite",
];

/** The CLI arguments for one run. The prompt is never among them (it goes on stdin). */
export function claudePoolArgs(req: AiRequest, config: AiConfig, cwd: string): string[] {
  const args = ["-p", "--output-format", "json", "--model", req.model];
  if (config.fallbackModel) args.push("--fallback-model", config.fallbackModel);
  args.push("--json-schema", JSON.stringify(req.jsonSchema));
  if (req.file) {
    // Read only, and only inside the run's own temp dir ("//" = absolute path rule).
    args.push("--tools", "Read", "--allowedTools", `Read(/${cwd}/**)`);
  } else {
    args.push("--tools", "");
  }
  args.push("--disallowedTools", ...DISALLOWED_TOOLS);
  args.push("--permission-mode", "dontAsk");
  if (req.file) args.push("--add-dir", cwd);
  args.push("--strict-mcp-config", "--setting-sources", "project", "--disable-slash-commands", "--no-session-persistence");
  return args;
}

/** An allowlist: secrets in process.env (DATABASE_URL, BETTER_AUTH_SECRET, …) never reach the child. */
export function claudePoolEnv(config: AiConfig, extraEnv: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    LANG: "C.UTF-8",
    TMPDIR: config.tmpDir,
    HOME: config.home,
    ...config.poolEnv,
    // claude-pool would otherwise read the nearest .env upward from its cwd.
    CLAUDE_POOL_ENV_FILE: "/dev/null",
    DISABLE_AUTOUPDATER: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    ...extraEnv,
  };
}

const EXTENSION = /^[a-z0-9]{1,5}$/;

export interface ClaudePoolOptions {
  /** Test only: extra variables for the child (e.g. FAKE_CLAUDE_MODE). */
  extraEnv?: Record<string, string>;
  /** One line per run. Never the prompt, file content, model output or stderr. */
  log?: (line: string) => void;
  /** Test only: sees the child's pid and cwd as soon as it starts. */
  onSpawn?: (info: { pid: number; cwd: string }) => void;
}

interface ChildOutcome {
  code: number | null;
  stdout: string;
  error?: AiErrorKind;
  spawnError?: NodeJS.ErrnoException;
}

/** Runs prompts through the local `claude-pool` CLI (a drop-in for `claude`). */
export class ClaudePoolProvider implements AiProvider {
  readonly name = "claude-pool" as const;

  constructor(
    private readonly config: AiConfig,
    private readonly opts: ClaudePoolOptions = {},
  ) {}

  private log(line: string) {
    (this.opts.log ?? ((l: string) => console.log(l)))(line);
  }

  async run(req: AiRequest): Promise<AiResult> {
    const started = Date.now();
    await mkdir(this.config.tmpDir, { recursive: true });
    await mkdir(this.config.home, { recursive: true, mode: 0o700 }).catch(() => undefined);
    const dir = await mkdtemp(join(this.config.tmpDir, "mt-ai-"));
    let outcome: ChildOutcome | undefined;
    let account: string | undefined;
    let kind: AiErrorKind | undefined;
    try {
      await chmod(dir, 0o700);
      if (req.file) {
        const ext = req.file.name.split(".").pop() ?? "";
        if (!req.file.name.startsWith("statement.") || !EXTENSION.test(ext)) throw new AiError("failed", "Bad file name");
        await writeFile(join(dir, req.file.name), req.file.bytes, { mode: 0o600 });
      }
      outcome = await this.spawnChild(req, dir);
      const result = this.mapOutcome(outcome, started);
      account = result.meta.account;
      return result;
    } catch (e) {
      kind = e instanceof AiError ? e.kind : "failed";
      throw e instanceof AiError ? e : new AiError("failed", "claude-pool run failed");
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
      const notFound = outcome?.spawnError?.code === "ENOENT";
      this.log(
        `ai run task=${req.task} model=${req.model} account=${account ?? "-"} durationMs=${Date.now() - started} ` +
          `exit=${outcome?.code ?? "-"} error=${kind ?? "none"}${notFound ? " (CLAUDE_POOL_BIN not found)" : ""}`,
      );
    }
  }

  private spawnChild(req: AiRequest, cwd: string): Promise<ChildOutcome> {
    return new Promise((resolve) => {
      const child = spawn(this.config.bin, claudePoolArgs(req, this.config, cwd), {
        cwd,
        env: claudePoolEnv(this.config, this.opts.extraEnv),
        shell: false,
        detached: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      let stdoutBytes = 0;
      let stderrTail = "";
      let error: AiErrorKind | undefined;
      let spawnError: NodeJS.ErrnoException | undefined;
      let killTimer: NodeJS.Timeout | undefined;

      const killGroup = (signal: NodeJS.Signals) => {
        if (child.pid === undefined) return;
        try {
          process.kill(-child.pid, signal);
        } catch {
          // Already gone.
        }
      };
      const stop = (kind: AiErrorKind) => {
        if (error) return;
        error = kind;
        killGroup("SIGTERM");
        killTimer = setTimeout(() => killGroup("SIGKILL"), KILL_GRACE_MS);
        killTimer.unref();
      };

      const timer = setTimeout(() => stop("timeout"), req.timeoutMs);
      if (child.pid !== undefined) this.opts.onSpawn?.({ pid: child.pid, cwd });

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutBytes += chunk.length;
        if (stdoutBytes > STDOUT_MAX) return stop("bad_output");
        stdout += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        // Kept only so a debugger can attach; never logged (it may hold financial data).
        stderrTail = (stderrTail + chunk.toString("utf8")).slice(-STDERR_KEEP);
      });
      child.stdin.on("error", () => undefined);
      child.on("error", (e: NodeJS.ErrnoException) => {
        spawnError = e;
        if (child.pid === undefined) {
          clearTimeout(timer);
          resolve({ code: null, stdout: "", error: "failed", spawnError: e });
        }
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (killTimer) clearTimeout(killTimer);
        // Make sure nothing of the group is left behind.
        killGroup("SIGKILL");
        resolve({ code, stdout, error: error ?? (spawnError ? "failed" : undefined), spawnError });
      });
      child.stdin.end(req.prompt);
    });
  }

  private mapOutcome(o: ChildOutcome, started: number): AiResult {
    if (o.error) throw new AiError(o.error, o.spawnError?.code === "ENOENT" ? "CLAUDE_POOL_BIN not found" : o.error);
    if (o.code === EXIT_EXHAUSTED) throw new AiError("exhausted", "Every pool account is at its limit");
    if (o.code !== 0) throw new AiError("failed", `claude-pool exited with ${o.code}`);
    let envelope: unknown;
    try {
      envelope = JSON.parse(o.stdout);
    } catch {
      throw new AiError("bad_output", "Output is not JSON");
    }
    if (typeof envelope !== "object" || envelope === null || Array.isArray(envelope)) {
      throw new AiError("bad_output", "Output is not a JSON object");
    }
    const env = envelope as Record<string, unknown>;
    if (env.is_error === true || env.subtype !== "success") throw new AiError("failed", "The CLI reported an error");
    const meta: AiResult["meta"] = { durationMs: Date.now() - started };
    if (typeof env.pool_account === "string") meta.account = env.pool_account;
    if (typeof env.total_cost_usd === "number") meta.costUsd = env.total_cost_usd;
    const structured = env.structured_output;
    if (typeof structured === "object" && structured !== null && !Array.isArray(structured)) {
      return { json: structured, meta };
    }
    const json = typeof env.result === "string" ? extractJsonObject(env.result) : null;
    if (json === null) throw new AiError("bad_output", "No JSON object in the result");
    return { json, meta };
  }
}
