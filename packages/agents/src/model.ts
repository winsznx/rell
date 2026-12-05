import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const DEFAULT_SCOUT_MODEL = "claude-opus-5-5";
export const DEFAULT_CHECKER_MODEL = "claude-sonnet-5-5";

/** PRD 12.7: a model that takes longer than this proposes nothing. */
export const MODEL_TIMEOUT_MS = 30_000;

export type AgentRole = "scout" | "checker";

export interface ModelReply {
  role: AgentRole;
  /** The model that actually served the response. */
  model: string;
  inputHash: string;
  /** Parsed JSON exactly as the model returned it, before any policy check. */
  output: unknown;
  stopReason: string | null;
  at: string;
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

export class AnthropicDecisionModel implements DecisionModel {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, timeout: MODEL_TIMEOUT_MS, maxRetries: 1 });
  }

  async decide(call: ModelCall): Promise<ModelReply | null> {
    const inputHash = inputHashOf(call.role, call.system, call.input);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.client.messages.parse({
          model: call.model,
          max_tokens: 16000,
          system: [{ type: "text", text: call.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: JSON.stringify(call.input) }],
          output_config: { effort: "medium", format: zodOutputFormat(call.schema) },
        });
        if (response.stop_reason === "refusal") return null;
        if (response.parsed_output == null) continue;
        return {
          role: call.role,
          model: response.model,
          inputHash,
          output: response.parsed_output,
          stopReason: response.stop_reason,
          at: new Date().toISOString(),
        };
      } catch (error) {
        if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.AuthenticationError) throw error;
        if (error instanceof Anthropic.APIError || error instanceof Anthropic.APIConnectionError) {
          if (attempt === 1) return null;
          continue;
        }
        throw error;
      }
    }
    return null;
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
