import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type AgentRole, BudgetedDecisionModel, type DecisionModel, type ModelCall, type ModelReply, type UsageStore, costOf } from "../src/model.ts";

const call: ModelCall = { role: "scout", model: "gpt-6-luna", system: "s", input: { findings: [] }, schema: z.object({}) };

function reply(): ModelReply {
  return { role: "scout", model: "gpt-6-luna", inputHash: "", output: {}, stopReason: "completed", at: "2026-12-05T12:00:00Z", usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: 100, costUsd: 0.00015 } };
}

class MemoryStore implements UsageStore {
  replies: ModelReply[] = [];
  constructor(private calls = 0, private cost = 0) {}
  async cachedReply(role: AgentRole, _model: string, inputHash: string): Promise<ModelReply | null> {
    return this.replies.find((r) => r.role === role && r.inputHash === inputHash) ?? null;
  }
  async today(): Promise<{ calls: number; costUsd: number }> {
    return { calls: this.calls, costUsd: this.cost };
  }
  async record(r: ModelReply): Promise<void> {
    this.replies.push(r);
    this.calls += 1;
    this.cost += r.usage?.costUsd ?? 0;
  }
}

class CountingModel implements DecisionModel {
  calls = 0;
  async decide(c: ModelCall): Promise<ModelReply | null> {
    this.calls += 1;
    const { inputHashOf } = await import("../src/model.ts");
    return { ...reply(), inputHash: inputHashOf(c.role, c.system, c.input) };
  }
}

describe("model spend controls", () => {
  it("reuses the stored reply for identical inputs instead of calling again", async () => {
    // #given
    const inner = new CountingModel();
    const model = new BudgetedDecisionModel(inner, new MemoryStore(), { dailyCalls: 10, dailyCostUsd: 1 });
    // #when
    await model.decide(call);
    const second = await model.decide(call);
    // #then
    expect({ calls: inner.calls, fromCache: second?.fromCache }).toEqual({ calls: 1, fromCache: true });
  });

  it("returns no reply once the daily call limit is reached", async () => {
    // #given
    const inner = new CountingModel();
    const model = new BudgetedDecisionModel(inner, new MemoryStore(10, 0), { dailyCalls: 10, dailyCostUsd: 1 });
    // #then
    expect(await model.decide(call)).toBeNull();
  });

  it("returns no reply once the daily cost limit is reached", async () => {
    // #given
    const model = new BudgetedDecisionModel(new CountingModel(), new MemoryStore(0, 0.5), { dailyCalls: 100, dailyCostUsd: 0.5 });
    // #then
    expect(await model.decide(call)).toBeNull();
  });

  it("prices gpt-6-luna usage from the published rates", () => {
    // #then
    expect(costOf("gpt-6-luna", { inputTokens: 2000, cachedInputTokens: 1000, outputTokens: 300 })).toBeCloseTo((1000 * 0.1 + 1000 * 0.01 + 300 * 0.5) / 1_000_000, 12);
  });
});
