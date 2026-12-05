import { randomUUID } from "node:crypto";
import type { AgentRole, BudgetEvent, ModelReply, UsageStore } from "@rell/agents";
import { modelCalls } from "@rell/db";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { Store } from "./store.ts";

/** Identical inputs within this window reuse the stored reply. Numbers are re-checked before signing anyway. */
const CACHE_WINDOW_MS = 24 * 60 * 60_000;

function startOfUtcDay(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export class PgUsageStore implements UsageStore {
  constructor(private readonly store: Store) {}

  async cachedReply(role: AgentRole, model: string, inputHash: string): Promise<ModelReply | null> {
    const [row] = await this.store.db
      .select()
      .from(modelCalls)
      .where(and(eq(modelCalls.role, role), eq(modelCalls.inputHash, inputHash), gte(modelCalls.at, new Date(Date.now() - CACHE_WINDOW_MS))))
      .orderBy(desc(modelCalls.at))
      .limit(1);
    if (!row || (row.model !== model && !row.model.startsWith(`${model}-`))) return null;
    return { role, model: row.model, inputHash, output: row.output, stopReason: "completed", at: row.at.toISOString() };
  }

  async today(): Promise<{ calls: number; costUsd: number }> {
    const [row] = await this.store.db
      .select({ calls: sql<number>`count(*)::int`, cost: sql<string>`coalesce(sum(${modelCalls.costUsd}), 0)` })
      .from(modelCalls)
      .where(gte(modelCalls.at, startOfUtcDay()));
    return { calls: row?.calls ?? 0, costUsd: Number(row?.cost ?? 0) };
  }

  async record(reply: ModelReply): Promise<void> {
    const usage = reply.usage ?? { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, costUsd: 0 };
    await this.store.db.insert(modelCalls).values({
      id: `mc_${randomUUID()}`,
      role: reply.role,
      model: reply.model,
      inputHash: reply.inputHash,
      output: reply.output as object,
      inputTokens: usage.inputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      outputTokens: usage.outputTokens,
      costUsd: usage.costUsd.toFixed(8),
    });
  }
}

export function logBudgetEvent(event: BudgetEvent): void {
  console.log(JSON.stringify({ level: event.kind === "over_budget" ? "warn" : "info", component: "model", ...event }));
}
