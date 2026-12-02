import { validateExtraction, EXTRACTION_JSON_SCHEMA, type ValidExtraction } from "@money/core";
import type { FileType } from "./file-type";
import { extensionOf, isBinary } from "./file-type";
import type { ExtractInput } from "./mock";
import { extractPrompt, RETRY_SUFFIX } from "./prompts";
import { AiError, type AiConfig, type AiProvider, type AiRequest, type AiResult } from "./provider";

export interface ExtractRequest {
  bytes: Uint8Array;
  /** Decoded text for CSV/text files. */
  text?: string;
  type: FileType;
  categories: string[];
  accounts: { name: string; currency: string }[];
  base: string;
  today: string;
  /** Set when a long text file is split: this run sees part `part` of `parts`. */
  part?: { part: number; parts: number };
  /** Set when a long PDF is split: this run reads only these pages. */
  pages?: { from: number; to: number };
}

export interface AiOutcome<T> {
  value: T;
  meta: AiResult["meta"];
}

/**
 * Runs a request and validates the output. One retry on bad output only (with a nudge);
 * never on a timeout. claude-pool reruns usage-limit cut-offs itself.
 */
export async function runValidated<T>(
  provider: AiProvider,
  req: AiRequest,
  validate: (json: unknown) => { ok: true; value: T } | { ok: false; error: string },
): Promise<AiOutcome<T>> {
  let attempt = req;
  for (let i = 0; ; i++) {
    try {
      const res = await provider.run(attempt);
      const v = validate(res.json);
      if (!v.ok) throw new AiError("bad_output", v.error);
      return { value: v.value, meta: res.meta };
    } catch (e) {
      if (!(e instanceof AiError) || e.kind !== "bad_output" || i > 0) throw e;
      attempt = { ...req, prompt: req.prompt + RETRY_SUFFIX };
    }
  }
}

export function aiExtractor(provider: AiProvider, config: Pick<AiConfig, "model" | "timeoutMs">) {
  return {
    async extract(r: ExtractRequest): Promise<AiOutcome<ValidExtraction>> {
      const binary = isBinary(r.type);
      const ext = extensionOf(r.type);
      const input: ExtractInput = {
        ...(binary ? {} : { text: r.text ?? new TextDecoder().decode(r.bytes) }),
        fileType: r.type,
        categories: r.categories,
        accounts: r.accounts,
        base: r.base,
        today: r.today,
      };
      const prompt = extractPrompt({
        text: input.text,
        ext,
        kind: r.type === "pdf" ? "pdf" : binary ? "image" : "text",
        categories: r.categories,
        accounts: r.accounts,
        base: r.base,
        today: r.today,
        part: r.part,
        pages: r.pages,
      });
      return runValidated(
        provider,
        {
          task: "extract",
          prompt,
          input,
          jsonSchema: EXTRACTION_JSON_SCHEMA,
          ...(binary ? { file: { name: `statement.${ext}`, bytes: r.bytes } } : {}),
          model: config.model,
          timeoutMs: config.timeoutMs,
        },
        (json) => validateExtraction(json, { categories: r.categories, today: r.today }),
      );
    },
  };
}

export type AiExtractor = ReturnType<typeof aiExtractor>;
