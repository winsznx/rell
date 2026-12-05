import { createHash } from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";

/**
 * gpt-6-luna is OpenAI's cheapest current model whose model page lists strict Structured Outputs
 * and Responses API support, and it accepts reasoning effort "none" (no reasoning tokens billed).
 */
export const DEFAULT_SCOUT_MODEL = "gpt-6-luna";
export const DEFAULT_CHECKER_MODEL = "gpt-6-luna";

/** PRD 12.7: a model that takes longer than this proposes nothing. */
export const MODEL_TIMEOUT_MS = 30_000;
/** A batch of findings needs well under this; the cap bounds the worst case. */
export const MAX_OUTPUT_TOKENS = 600;

/** USD per 1M tokens, from OpenAI's pricing page on 5 December 2026. */
export const MODEL_PRICES: Readonly<Record<string, { input: number; cachedInput: number; output: number }>> = {
  "gpt-6-luna": { input: 0.1, cachedInput: 0.01, output: 0.5 },
  "gpt-5-nano": { input: 0.05, cachedInput: 0.005, output: 0.4 },
  "gpt-5.4-nano": { input: 0.2, cachedInput: 0.02, output: 1.25 },
};

export type AgentRole = "scout" | "checker";

export interface ModelUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface ModelReply {
  role: AgentRole;
  /** The model that actually served the response. */
  model: string;
  inputHash: string;
  /** Parsed JSON exactly as the model returned it, before any policy check. */
  output: unknown;
  stopReason: string | null;
  at: string;
  /** Absent when the reply came from the cache or a recording. */
  usage?: ModelUsage;
  fromCache?: boolean;
}

export interface ModelCall {
  role: AgentRole;
  model: string;
  system: string;
  input: unknown;
  schema: z.ZodType;
}

/** Live or recorded. Recorded replies reproduce the same proposals from the same inputs (AC9.3). */
export interface DecisionModel {
  decide(call: ModelCall): Promise<ModelReply | null>;
}

export function inputHashOf(role: AgentRole, system: string, input: unknown): string {
  return createHash("sha256").update(`${role}\n${system}\n${JSON.stringify(input)}`).digest("hex");
}

export function costOf(model: string, usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number }): number {
  const price = MODEL_PRICES[model] ?? MODEL_PRICES[model.replace(/-\d{4}-\d{2}-\d{2}$/, "")];
  if (!price) return 0;
  const uncached = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
  return (uncached * price.input + usage.cachedInputTokens * price.cachedInput + usage.outputTokens * price.output) / 1_000_000;
}

export class OpenAIDecisionModel implements DecisionModel {
  private readonly client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey, timeout: MODEL_TIMEOUT_MS, maxRetries: 1 });
  }

  async decide(call: ModelCall): Promise<ModelReply | null> {
    const inputHash = inputHashOf(call.role, call.system, call.input);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.client.responses.parse({
          model: call.model,
          instructions: call.system,
          input: JSON.stringify(call.input),
          text: { format: zodTextFormat(call.schema, `${call.role}_choices`) },
          reasoning: { effort: "none" },
          max_output_tokens: MAX_OUTPUT_TOKENS,
          prompt_cache_key: `rell-${call.role}`,
          store: false,
        });
        const usage: ModelUsage = {
          inputTokens: response.usage?.input_tokens ?? 0,
          cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? 0,
          outputTokens: response.usage?.output_tokens ?? 0,
          costUsd: 0,
        };
        usage.costUsd = costOf(response.model, usage);
        if (response.status !== "completed" || response.output_parsed == null) continue;
        return {
          role: call.role,
          model: response.model,
          inputHash,
          output: response.output_parsed,
          stopReason: response.status ?? null,
          at: new Date().toISOString(),
          usage,
        };
      } catch (error) {
        if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.BadRequestError || error instanceof OpenAI.PermissionDeniedError) throw error;
        if (error instanceof OpenAI.APIError) {
          if (attempt === 1) return null;
          continue;
        }
        throw error;
      }
    }
    return null;
  }
}

/** Persistence for the reply cache, the daily budget and the usage log. The server backs it with Postgres. */
export interface UsageStore {
  cachedReply(role: AgentRole, model: string, inputHash: string): Promise<ModelReply | null>;
  today(): Promise<{ calls: number; costUsd: number }>;
  record(reply: ModelReply): Promise<void>;
}

export interface BudgetLimits {
  dailyCalls: number;
  dailyCostUsd: number;
}

export type BudgetEvent =
  | { kind: "cache_hit"; role: AgentRole; inputHash: string }
  | { kind: "over_budget"; role: AgentRole; calls: number; costUsd: number }
  | { kind: "call"; role: AgentRole; model: string; usage: ModelUsage | undefined };

/**
 * Keeps model spend low (owner's rule): identical inputs reuse the stored reply, and a daily
 * call and cost ceiling turns further calls into the honest "model unavailable" state.
 */
export class BudgetedDecisionModel implements DecisionModel {
  constructor(
    private readonly inner: DecisionModel,
    private readonly store: UsageStore,
    private readonly limits: BudgetLimits,
    private readonly onEvent: (event: BudgetEvent) => void = () => undefined,
  ) {}

  async decide(call: ModelCall): Promise<ModelReply | null> {
    const inputHash = inputHashOf(call.role, call.system, call.input);
    const cached = await this.store.cachedReply(call.role, call.model, inputHash);
    if (cached) {
      this.onEvent({ kind: "cache_hit", role: call.role, inputHash });
      return { ...cached, fromCache: true };
    }
    const spent = await this.store.today();
    if (spent.calls >= this.limits.dailyCalls || spent.costUsd >= this.limits.dailyCostUsd) {
      this.onEvent({ kind: "over_budget", role: call.role, calls: spent.calls, costUsd: spent.costUsd });
      return null;
    }
    const reply = await this.inner.decide(call);
    if (reply) {
      await this.store.record(reply);
      this.onEvent({ kind: "call", role: call.role, model: reply.model, usage: reply.usage });
    }
    return reply;
  }
}

/** Replays replies recorded earlier, keyed by role and input hash. Unknown inputs get no reply. */
export class RecordedDecisionModel implements DecisionModel {
  private readonly byKey: Map<string, ModelReply>;

  constructor(replies: readonly ModelReply[]) {
    this.byKey = new Map(replies.map((r) => [`${r.role}:${r.inputHash}`, r]));
  }

  async decide(call: ModelCall): Promise<ModelReply | null> {
    return this.byKey.get(`${call.role}:${inputHashOf(call.role, call.system, call.input)}`) ?? null;
  }
}

/** Used when no key is configured: the honest "model down" state (PRD 12.7). */
export class UnavailableDecisionModel implements DecisionModel {
  async decide(): Promise<ModelReply | null> {
    return null;
  }
}
