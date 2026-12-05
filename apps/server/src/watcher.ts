import type { Network } from "@rell/core";
import { owners, sessions, steps as stepsTable } from "@rell/db";
import { and, eq, gt, inArray } from "drizzle-orm";
import type { SessionOwner } from "./auth.ts";
import { type DecisionDeps, runScan } from "./decisions.ts";
import { settle } from "./executor.ts";

export const WATCH_INTERVAL_MS = 5 * 60_000;

function log(message: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level: "info", component: "watcher", message, ...extra }));
}

/**
 * Every five minutes, for owners with a live session (AC13.1): rescan with both agents, which
 * creates proposals for new or changed findings and withdraws drifted ones with an HCS record
 * (AC13.2, AC13.3); and reconcile steps whose outcome is unknown, by transaction ID (AC10.3).
 */
export async function watchOnce(deps: DecisionDeps): Promise<void> {
  const db = deps.store.db;
  const active = await db
    .selectDistinct({ owner: owners })
    .from(sessions)
    .innerJoin(owners, eq(owners.id, sessions.ownerId))
    .where(gt(sessions.expiresAt, new Date()));

  for (const { owner } of active) {
    const session: SessionOwner = {
      ownerId: owner.id,
      accountId: owner.accountId,
      network: owner.network as Network,
      evmAddress: owner.evmAddress,
      keyType: owner.keyType,
      acctSalt: owner.acctSalt,
    };
    const unknown = await db.select().from(stepsTable).where(and(eq(stepsTable.ownerId, owner.id), inArray(stepsTable.state, ["unknown", "submitted"])));
    for (const step of unknown) {
      try {
        const result = await settle(deps, session, step.id);
        log("reconciled step", { step: step.id, state: result.step.state });
      } catch (error) {
        log("reconcile failed", { step: step.id, error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (!deps.audit.available || deps.config.killSwitch) continue;
    try {
      const scan = await runScan(deps, session);
      log("rescanned owner", { scan: scan.scanId, decisions: scan.decisions.length });
    } catch (error) {
      log("rescan failed", { owner: owner.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
}

export function startWatcher(deps: DecisionDeps): () => void {
  let running = false;
  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await watchOnce(deps);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), WATCH_INTERVAL_MS);
  return () => clearInterval(timer);
}
