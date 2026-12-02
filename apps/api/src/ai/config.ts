import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AiConfig } from "./provider";

const POOL_VARS = ["CLAUDE_POOL_DIR", "CLAUDE_POOL_STATE", "CLAUDE_POOL_LOG", "CLAUDE_POOL_SERVER_ID", "CLAUDE_POOL_BINARY"];

function positiveInt(e: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = e[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Invalid environment variable ${name}: expected a positive integer`);
  return n;
}

/**
 * AI settings from the environment; null when AI_PROVIDER is unset or empty (the AI
 * features are off). Invalid values throw at startup.
 */
export function aiConfigFromEnv(e: NodeJS.ProcessEnv = process.env): AiConfig | null {
  const provider = (e.AI_PROVIDER ?? "").trim();
  if (!provider) return null;
  if (provider !== "claude-pool" && provider !== "mock") {
    throw new Error(`Invalid environment variable AI_PROVIDER: ${provider} (use claude-pool or mock)`);
  }
  const tmpDir = e.AI_TMP_DIR || tmpdir();
  const model = e.AI_MODEL || "sonnet";
  const poolEnv: Record<string, string> = {};
  for (const name of POOL_VARS) if (e[name]) poolEnv[name] = e[name]!;
  return {
    provider,
    bin: e.CLAUDE_POOL_BIN || "claude-pool",
    model,
    insightsModel: e.AI_INSIGHTS_MODEL || model,
    fallbackModel: e.AI_FALLBACK_MODEL || null,
    timeoutMs: positiveInt(e, "AI_TIMEOUT_MS", 150_000),
    askTimeoutMs: positiveInt(e, "AI_ASK_TIMEOUT_MS", 60_000),
    maxFileMb: positiveInt(e, "AI_MAX_FILE_MB", 100),
    concurrency: positiveInt(e, "AI_CONCURRENCY", 2),
    tmpDir,
    home: e.AI_HOME || join(tmpDir, "money-ai-home"),
    limits: {
      importsPerDay: positiveInt(e, "AI_LIMIT_IMPORTS_PER_DAY", 20),
      asksPerDay: positiveInt(e, "AI_LIMIT_ASK_PER_DAY", 30),
      refreshesPerDay: positiveInt(e, "AI_LIMIT_REFRESH_PER_DAY", 10),
    },
    poolEnv,
  };
}

/** Defaults (as if AI_PROVIDER=mock and nothing else were set), with overrides. For tests. */
export function aiConfig(overrides: Partial<AiConfig> = {}): AiConfig {
  return { ...aiConfigFromEnv({ AI_PROVIDER: "mock" })!, ...overrides };
}
