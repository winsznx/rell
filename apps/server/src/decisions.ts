import { randomUUID } from "node:crypto";
import {
  type AgentChoice,
  type Candidate,
  DEFAULT_LIMITS,
  type Decision,
  type DecisionsResponse,
  type DecisionState,
  type Finding,
  type OwnerLimits,
  type Refusal,
  type ScanResponse,
  type SpendEntry,
  type Step,
} from "@rell/core";
import { type DecideResult, type DecisionModel, decide } from "@rell/agents";
import { decisions, findings as findingsTable, limits as limitsTable, spendLedger, steps as stepsTable } from "@rell/db";
import { hashAccount, hashInputs } from "@rell/hedera";
import { planFor } from "@rell/verify";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./app.ts";
import { type Audit, draft } from "./audit.ts";
import { type SessionOwner, requireOwner } from "./auth.ts";
import { checkAccount } from "./check.ts";
import type { Config } from "./config.ts";
import { apiError } from "./http.ts";
import type { Store } from "./store.ts";
import type { Telegram } from "./telegram.ts";

export const PROPOSAL_TTL_MINUTES = 10;
const OPEN_STATES: DecisionState[] = ["proposed", "building", "awaiting_signature", "rechecking", "submitted", "unknown", "succeeded"];

type DecisionRow = typeof decisions.$inferSelect;
type StepRow = typeof stepsTable.$inferSelect;

export function stepFromRow(row: StepRow): Step {
  const result = (row.result ?? {}) as { received?: Step["received"]; stateAt?: Step["stateAt"] };
  return {
    id: row.id,
    ordinal: row.ordinal,
    kind: row.kind as Step["kind"],
    state: row.state as DecisionState,
    txId: row.txId,
    minOut: row.minOut,
    feeChargedTinybar: row.feeCharged,
    signingPath: row.signingPath as Step["signingPath"],
    errorCode: row.errorCode,
    received: result.received ?? null,
    stateAt: result.stateAt ?? {},
  };
}

export function decisionFromRow(row: DecisionRow, steps: StepRow[], proposedSequence: number | null): Decision {
  return {
    id: row.id,
    findingId: row.findingId,
    candidateId: row.candidateId,
    ownerChoice: row.ownerChoice,
    scout: (row.scout as AgentChoice | null) ?? null,
    checker: (row.checker as AgentChoice | null) ?? null,
    reason: row.reason,
    state: row.state as DecisionState,
    refusal: (row.refusal as Refusal | null) ?? null,
    steps: steps.filter((s) => s.decisionId === row.id).sort((a, b) => a.ordinal - b.ordinal).map(stepFromRow),
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    proposedHcsSequence: proposedSequence,
  };
}

export async function loadLimits(store: Store, ownerId: string): Promise<OwnerLimits> {
  const [row] = await store.db.select().from(limitsTable).where(eq(limitsTable.ownerId, ownerId)).limit(1);
  if (!row) return DEFAULT_LIMITS;
  return {
    perActionTinybar: row.perActionHbar,
    perDayTinybar: row.perDayHbar,
    reserveFloorTinybar: row.reserveFloor,
    maxImpactBps: row.maxImpactBps,
    slippageBps: row.slippageBps,
  };
}

export async function loadLedger(store: Store, ownerId: string): Promise<SpendEntry[]> {
  const since = new Date(Date.now() - 24 * 60 * 60_000);
  const rows = await store.db.select().from(spendLedger).where(and(eq(spendLedger.ownerId, ownerId), gt(spendLedger.at, since), isNull(spendLedger.reversedAt)));
  return rows.map((r) => ({ at: r.at.getTime(), tinybar: BigInt(r.hbarValue) }));
}

function rulesFor(finding: Finding, candidate: Candidate | undefined): string[] {
  if (!candidate || candidate.code !== "claim_swap" || finding.data.kind !== "airdrop") return [];
  return ["pool_ok", "impact_ok", "value_ok", ...(finding.data.secondPriceDiffBps !== null ? ["price_ok"] : []), "limit_ok"];
}

function assetOf(finding: Finding): string | null {
  if (finding.data.kind === "airdrop") return finding.data.token.tokenId;
  if (finding.data.kind === "allowance") return finding.data.token?.tokenId ?? "HBAR";
  return "HBAR";
}

/** AC13.3: a proposal stands while its minimum stays within this much of a fresh quote. */
export const DRIFT_TOLERANCE_BPS = 50n;

export function withinTolerance(before: Record<string, string>, after: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (key === "quoteTinybar") continue;
    const a = before[key];
    const b = after[key];
    if (key === "amountOutMin" && a && b && /^\d+$/.test(a) && /^\d+$/.test(b)) {
      const old = BigInt(a);
      const diff = old > BigInt(b) ? old - BigInt(b) : BigInt(b) - old;
      if (old === 0n || diff * 10_000n > old * DRIFT_TOLERANCE_BPS) return false;
      continue;
    }
    if (a !== b) return false;
  }
  return true;
}

/**
 * Findings whose allowed options and numbers match an open model decision within tolerance.
 * They keep that decision and are not sent to the model again (owner's spend rule).
 */
export function unchangedFindings(current: readonly Finding[], open: readonly DecisionRow[]): Set<string> {
  const out = new Set<string>();
  for (const finding of current) {
    if (finding.candidates.length < 2) continue;
    const previous = open.find((d) => d.findingId === finding.id && (d.state === "proposed" || d.state === "vetoed"));
    if (!previous) continue;
    const before = (previous.finding as Finding).candidates;
    if (before.length !== finding.candidates.length) continue;
    const same = finding.candidates.every((c) => {
      const old = before.find((b) => b.id === c.id);
      return old !== undefined && withinTolerance(old.params, c.params);
    });
    if (same) out.add(finding.id);
  }
  return out;
}

export interface DecisionDeps {
  config: Config;
  store: Store;
  audit: Audit;
  model: DecisionModel;
  telegram?: Telegram;
}

/** Runs one scan with both agents and records every outcome on HCS before it can be approved. */
export async function runScan(deps: DecisionDeps, owner: SessionOwner): Promise<ScanResponse> {
  const { config, store, audit, model } = deps;
  const limits = await loadLimits(store, owner.ownerId);
  const ledger = await loadLedger(store, owner.ownerId);
  const singleKey = owner.keyType === "ED25519" || owner.keyType === "ECDSA_SECP256K1";
  const started = Date.now();
  const result = await checkAccount(owner.accountId, {
    network: owner.network,
    limits,
    spendLedger: ledger,
    executable: owner.network === "testnet" && singleKey && !config.killSwitch && audit.available,
  });
  const scanId = await store.recordScan(result, Date.now() - started);
  const acct = hashAccount(owner.accountId, owner.acctSalt);

  const open = await store.db.select().from(decisions).where(and(eq(decisions.ownerId, owner.ownerId), inArray(decisions.state, [...OPEN_STATES, "refused", "vetoed", "held"])));
  const unchanged = unchangedFindings(result.findings, open);
  for (const id of unchanged) {
    const previous = open.find((d) => d.findingId === id && d.state === "proposed");
    if (previous) await store.db.update(decisions).set({ expiresAt: new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60_000) }).where(eq(decisions.id, previous.id));
  }
  const decided: DecideResult = await decide(
    result.findings.filter((f) => !unchanged.has(f.id)),
    model,
    { scoutModel: config.scoutModel, checkerModel: config.checkerModel },
  );

  for (const finding of result.findings) {
    await store.db
      .insert(findingsTable)
      .values({ id: finding.id, scanId, ownerId: owner.ownerId, kind: finding.kind, ref: finding.data, fingerprint: finding.fingerprint, state: finding.verdict })
      .onConflictDoUpdate({ target: [findingsTable.ownerId, findingsTable.fingerprint], set: { scanId, ref: finding.data, state: finding.verdict } });
  }

  let newActionable = 0;
  for (const outcome of decided.outcomes) {
    const finding = result.findings.find((f) => f.id === outcome.findingId);
    if (!finding) continue;
    const candidate = finding.candidates.find((c) => c.id === outcome.candidateId);
    const previous = open.find((d) => d.findingId === finding.id);
    const sameAsBefore =
      previous !== undefined &&
      previous.state === outcome.state &&
      previous.candidateId === outcome.candidateId &&
      withinTolerance((previous.finding as Finding).candidates.find((c) => c.id === outcome.candidateId)?.params ?? {}, candidate?.params ?? {});
    if (sameAsBefore && previous) {
      if (previous.state === "proposed") {
        await store.db.update(decisions).set({ expiresAt: new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60_000) }).where(eq(decisions.id, previous.id));
      }
      continue;
    }
    if (previous && OPEN_STATES.includes(previous.state as DecisionState) && previous.state !== "proposed") continue;

    const decisionId = `dec_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    if (previous && previous.state === "proposed") {
      await store.db.update(decisions).set({ state: "withdrawn" }).where(eq(decisions.id, previous.id));
      await audit.write("scout", draft({ t: "withdrawn", d: previous.id, acct, kind: finding.kind, asset: assetOf(finding), why: "Numbers changed since the proposal." }));
    }

    const base = {
      id: decisionId,
      findingId: finding.id,
      ownerId: owner.ownerId,
      candidateId: outcome.candidateId,
      reason: outcome.reason,
      refusal: outcome.refusal,
      finding,
      expiresAt: new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60_000),
    };
    const common = { d: decisionId, acct, kind: finding.kind, asset: assetOf(finding), in: hashInputs(finding.inputs) };

    if (outcome.state === "held") {
      await store.db.insert(decisions).values({ ...base, state: "held", scout: outcome.scout, checker: null });
      continue;
    }
    if (outcome.state === "refused") {
      await store.db.insert(decisions).values({ ...base, state: "refused", scout: null, checker: null });
      const code = outcome.refusal?.code ?? null;
      await audit.write("scout", draft({ t: "refused", ...common, code, model: "code", why: outcome.reason.slice(0, 200) }));
      continue;
    }

    const scoutRecord = await audit.write(
      "scout",
      draft({
        t: "proposed",
        ...common,
        action: outcome.scout?.candidateId ?? outcome.candidateId,
        amt: candidate?.params.amountIn ?? null,
        min: candidate?.params.amountOutMin ?? null,
        rules: rulesFor(finding, candidate),
        model: outcome.scout?.model ?? "code",
        why: (outcome.scout?.reason ?? outcome.reason).slice(0, 280),
      }),
    );
    let checkerRecord: { sequence: number } | null = null;
    if (outcome.checker) {
      checkerRecord = await audit.write(
        "checker",
        draft({
          t: outcome.state === "vetoed" ? "vetoed" : "proposed",
          ...common,
          action: outcome.checker.candidateId,
          code: outcome.state === "vetoed" ? "checker_veto" : null,
          model: outcome.checker.model,
          why: outcome.checker.reason.slice(0, 280),
          extra: { verdict: outcome.checker.verdict ?? "agree" },
        }),
      );
    }
    const scout: AgentChoice = outcome.scout
      ? { ...outcome.scout, hcsSequence: scoutRecord.sequence }
      : { agent: "scout", model: "code", candidateId: outcome.candidateId, reason: outcome.reason, reasonReplaced: false, hcsSequence: scoutRecord.sequence };
    const checker = outcome.checker && checkerRecord ? { ...outcome.checker, hcsSequence: checkerRecord.sequence } : null;
    await store.db.insert(decisions).values({
      ...base,
      state: outcome.state,
      scout,
      checker,
      final: outcome.chosenBy,
    });
    if (outcome.state === "proposed" && candidate && planFor(finding, candidate).length > 0) newActionable += 1;
  }

  if (newActionable > 0 && deps.telegram) {
    await deps.telegram.notifyOwner(owner.ownerId, deps.telegram.proposalNotice(newActionable)).catch((error: unknown) => {
      console.error(JSON.stringify({ level: "warn", message: "telegram notice failed", error: error instanceof Error ? error.message : String(error) }));
    });
  }

  return { scanId, ...(await listDecisions(store, owner)) };
}

export async function listDecisions(store: Store, owner: SessionOwner): Promise<DecisionsResponse> {
  const rows = await store.db.select().from(decisions).where(eq(decisions.ownerId, owner.ownerId)).orderBy(desc(decisions.createdAt)).limit(100);
  const latestByFinding = new Map<string, DecisionRow>();
  for (const row of rows) if (!latestByFinding.has(row.findingId)) latestByFinding.set(row.findingId, row);
  const current = [...latestByFinding.values()];
  const ids = current.map((r) => r.id);
  const stepRows = ids.length ? await store.db.select().from(stepsTable).where(inArray(stepsTable.decisionId, ids)) : [];
  const now = new Date();
  return {
    decisions: current.map((row) => {
      const decision = decisionFromRow(row, stepRows, (row.scout as AgentChoice | null)?.hcsSequence ?? null);
      if (decision.state === "proposed" && row.expiresAt < now) {
        return { ...decision, state: "withdrawn" as const, refusal: { code: "stale" as const, params: { minutes: String(PROPOSAL_TTL_MINUTES) } } };
      }
      return decision;
    }),
    findings: current.map((row) => row.finding as Finding),
  };
}

const choiceBody = z.object({ candidateId: z.string().min(1) });

export function registerDecisions(app: Hono<AppEnv>, deps: DecisionDeps): void {
  const auth = requireOwner(deps.store);

  app.post("/api/scans", auth, async (c) => {
    const owner = c.get("owner");
    if (!deps.audit.available) return apiError(c, 503, "source_unavailable", "The audit topic isn't reachable, so nothing is proposed.");
    return c.json(await runScan(deps, owner));
  });

  app.get("/api/decisions", auth, async (c) => c.json(await listDecisions(deps.store, c.get("owner"))));

  app.post("/api/decisions/:id/choice", auth, async (c) => {
    const owner = c.get("owner");
    const parsed = choiceBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_request", "Pick one of the allowed options.");
    const [row] = await deps.store.db.select().from(decisions).where(and(eq(decisions.id, c.req.param("id")), eq(decisions.ownerId, owner.ownerId))).limit(1);
    if (!row) return apiError(c, 404, "not_found", "No such proposal.");
    if (row.state !== "proposed" && row.state !== "vetoed" && row.state !== "held") return apiError(c, 409, "conflict", "This proposal can't be changed now.");
    const finding = row.finding as Finding;
    const candidate = finding.candidates.find((cand) => cand.id === parsed.data.candidateId);
    if (!candidate) return apiError(c, 400, "invalid_request", "That option isn't one code allowed.");
    planFor(finding, candidate);
    const acct = hashAccount(owner.accountId, owner.acctSalt);
    const record = await deps.audit.write(
      "scout",
      draft({ t: "proposed", d: row.id, acct, kind: finding.kind, asset: assetOf(finding), action: candidate.id, amt: candidate.params.amountIn ?? null, min: candidate.params.amountOutMin ?? null, rules: rulesFor(finding, candidate), owner: true, model: "owner", why: "Owner picked another option code allowed." }),
    );
    const scout = { agent: "scout", model: "owner", candidateId: candidate.id, reason: "Owner picked another option code allowed.", reasonReplaced: false, hcsSequence: record.sequence } satisfies AgentChoice;
    await deps.store.db
      .update(decisions)
      .set({ candidateId: candidate.id, ownerChoice: true, state: "proposed", final: "owner", scout, refusal: null, expiresAt: new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60_000) })
      .where(eq(decisions.id, row.id));
    return c.json(await listDecisions(deps.store, owner));
  });

  app.post("/api/decisions/:id/decline", auth, async (c) => {
    const owner = c.get("owner");
    const [row] = await deps.store.db.select().from(decisions).where(and(eq(decisions.id, c.req.param("id")), eq(decisions.ownerId, owner.ownerId))).limit(1);
    if (!row) return apiError(c, 404, "not_found", "No such proposal.");
    if (row.state !== "proposed") return apiError(c, 409, "conflict", "Only an open proposal can be declined.");
    await deps.store.db.update(decisions).set({ state: "declined" }).where(eq(decisions.id, row.id));
    const finding = row.finding as Finding;
    await deps.audit.write("scout", draft({ t: "declined", d: row.id, acct: hashAccount(owner.accountId, owner.acctSalt), kind: finding.kind, asset: assetOf(finding), owner: true }));
    return c.json(await listDecisions(deps.store, owner));
  });
}
