export type AiTask = "extract" | "insights" | "ask";

export interface AiRequest {
  task: AiTask;
  /** Rendered prompt (instructions plus data). Sent on stdin, never in argv. */
  prompt: string;
  /** Structured input, so MockAiProvider can compute an answer without parsing the prompt. */
  input: unknown;
  jsonSchema: object;
  /**
   * A binary file the model reads (PDF, image). The provider writes it into a fresh
   * temp dir (its cwd) as `name`, lets the model Read only that dir, and removes it after.
   */
  file?: { name: string; bytes: Uint8Array };
  model: string;
  timeoutMs: number;
}

export interface AiResult {
  /** Still untrusted. */
  json: unknown;
  meta: { durationMs: number; account?: string; costUsd?: number };
}

export type AiErrorKind = "timeout" | "exhausted" | "busy" | "failed" | "bad_output";

export class AiError extends Error {
  override name = "AiError";
  constructor(
    readonly kind: AiErrorKind,
    message: string = kind,
  ) {
    super(message);
  }
}

export interface AiProvider {
  readonly name: "claude-pool" | "mock";
  run(req: AiRequest): Promise<AiResult>;
}

export interface AiLimits {
  importsPerDay: number;
  asksPerDay: number;
  refreshesPerDay: number;
}

export interface AiConfig {
  provider: "claude-pool" | "mock";
  /** CLAUDE_POOL_BIN */
  bin: string;
  model: string;
  insightsModel: string;
  fallbackModel: string | null;
  timeoutMs: number;
  askTimeoutMs: number;
  maxFileMb: number;
  concurrency: number;
  /** Parent of per-run temp dirs. */
  tmpDir: string;
  /** HOME for the child process. */
  home: string;
  limits: AiLimits;
  /** CLAUDE_POOL_* settings passed through to the child (and nothing else from process.env). */
  poolEnv: Record<string, string>;
}

/** Error codes stored on drafts and insights, and returned by the AI routes. */
export type AiErrorCode = "AI_TIMEOUT" | "AI_BAD_OUTPUT" | "AI_BUSY" | "AI_FAILED";

export function errorCodeOf(e: unknown): AiErrorCode {
  if (!(e instanceof AiError)) return "AI_FAILED";
  switch (e.kind) {
    case "timeout":
      return "AI_TIMEOUT";
    case "bad_output":
      return "AI_BAD_OUTPUT";
    case "busy":
    case "exhausted":
      return "AI_BUSY";
    default:
      return "AI_FAILED";
  }
}

/** User-facing copy per code. Never model or stderr text. */
export const AI_ERROR_COPY: Record<AiErrorCode | "AI_UNAVAILABLE" | "AI_CONSENT_REQUIRED" | "RATE_LIMITED", string> = {
  AI_UNAVAILABLE: "Smart features are turned off on this server.",
  AI_CONSENT_REQUIRED: "Allow Claude to read your data first.",
  RATE_LIMITED: "You've reached today's limit. Try again tomorrow.",
  AI_BUSY: "Claude is busy right now. Try again in a few minutes.",
  AI_TIMEOUT: "Claude took too long. Try a smaller file.",
  AI_BAD_OUTPUT: "Claude's answer didn't make sense. Try again.",
  AI_FAILED: "Claude couldn't do this right now. Try again later.",
};

export const AI_ERROR_STATUS: Record<AiErrorCode, 502 | 503 | 504> = {
  AI_BUSY: 503,
  AI_TIMEOUT: 504,
  AI_BAD_OUTPUT: 502,
  AI_FAILED: 502,
};
