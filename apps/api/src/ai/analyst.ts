import {
  ASK_JSON_SCHEMA,
  INSIGHTS_JSON_SCHEMA,
  validateAskAnswer,
  validateInsights,
  type AskAnswer,
  type InsightPayload,
  type Insights,
} from "@money/core";
import { runValidated, type AiOutcome } from "./extractor";
import type { AnalystInput } from "./mock";
import { askPrompt, insightsPrompt } from "./prompts";
import type { AiConfig, AiProvider } from "./provider";

/** Insights and "Ask about my spending". Only the aggregate payload is sent; no tools. */
export function aiAnalyst(provider: AiProvider, config: Pick<AiConfig, "insightsModel" | "timeoutMs" | "askTimeoutMs">) {
  return {
    insights(payload: InsightPayload): Promise<AiOutcome<Insights>> {
      const input: AnalystInput = { payload };
      return runValidated(
        provider,
        {
          task: "insights",
          prompt: insightsPrompt(payload),
          input,
          jsonSchema: INSIGHTS_JSON_SCHEMA,
          model: config.insightsModel,
          timeoutMs: config.timeoutMs,
        },
        (json) => validateInsights(json, payload),
      );
    },

    ask(payload: InsightPayload, question: string): Promise<AiOutcome<AskAnswer>> {
      const input: AnalystInput = { payload, question };
      return runValidated(
        provider,
        {
          task: "ask",
          prompt: askPrompt(payload, question),
          input,
          jsonSchema: ASK_JSON_SCHEMA,
          model: config.insightsModel,
          timeoutMs: config.askTimeoutMs,
        },
        (json) => validateAskAnswer(json, payload),
      );
    },
  };
}

export type AiAnalyst = ReturnType<typeof aiAnalyst>;
