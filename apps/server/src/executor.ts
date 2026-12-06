import { randomUUID } from "node:crypto";
import { Client } from "@hiero-ledger/sdk";
import {
  type BuiltStep,
  type Candidate,
  type DecisionState,
  type Finding,
  NETWORK_IDS,
  type Refusal,
  type Step,
  type StepResult,
  checkLimits,
  checkSlippage,
  formatHbar,
} from "@rell/core";
import { decisions, hcsRecords, spendLedger, steps as stepsTable } from "@rell/db";
import { MirrorClient, type MirrorTransaction, buildStep, hashAccount, publicKeyFromMirror, attachOwnerSignature, decodeSignatureMap, quoteV1, signatureMapFromSignedTransaction } from "@rell/hedera";
import { type StepExpectation, type VerifyContext, decodeTransaction, planFor, verifyTransaction } from "@rell/verify";
import { and, eq } from "drizzle-orm";
import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./app.ts";
import { draft } from "./audit.ts";
import { type SessionOwner, requireOwner } from "./auth.ts";
import { type DecisionDeps, PROPOSAL_TTL_MINUTES, decisionFromRow, listDecisions, loadLedger, loadLimits, stepFromRow } from "./decisions.ts";
import { apiError } from "./http.ts";

type DecisionRow = typeof decisions.$inferSelect;
type StepRow = typeof stepsTable.$inferSelect;

class StepRefused extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.code);
  }
}

const IN_FLIGHT: DecisionState[] = ["awaiting_signature", "rechecking", "submitted", "unknown"];

function verifyContext(decisionId: string, owner: SessionOwner): VerifyContext {
  const router = NETWORK_IDS[owner.network].routerV1;
  return { decisionId, owner: owner.accountId, ownerEvm: owner.evmAddress ?? "", allowedSpenders: [router], allowedContracts: [router] };
}

function stamp(row: StepRow | undefined, state: DecisionState): { received?: Step["received"]; stateAt: Step["stateAt"] } {
  const result = (row?.result ?? {}) as { received?: Step["received"]; stateAt?: Step["stateAt"] };
  return { ...result, stateAt: { ...(result.stateAt ?? {}), [state]: new Date().toISOString() } };
}

/** Guards that must hold again right before building and again right before sending (PRD 10.2, 12.4). */
async function recheck(expectation: StepExpectation, finding: Finding, owner: SessionOwner, deps: DecisionDeps, countsTowardLimit: bigint): Promise<void> {
  const mirror = new MirrorClient(owner.network);
  if (expectation.kind === "claim") {
    const pending = await mirror.pendingAirdrops(owner.accountId);
    for (const airdrop of expectation.airdrops) {
      const item = pending.find((p) => p.sender_id === airdrop.senderId && p.token_id === airdrop.tokenId && (airdrop.serial === undefined || p.serial_number === airdrop.serial));
      if (!item) throw new StepRefused({ code: "sender_gone", params: {} });
      if (airdrop.serial === undefined) {
        const held = await mirror.tokenBalance(airdrop.tokenId, airdrop.senderId);
        if (held < BigInt(item.amount)) throw new StepRefused({ code: "sender_gone", params: {} });
      }
    }
  }
  if (expectation.kind === "approve") {
    const held = await mirror.tokenBalance(expectation.tokenId, owner.accountId);
    if (held < BigInt(expectation.amount)) throw new StepRefused({ code: "tx_mismatch", params: {} });
  }
  if (expectation.kind === "swap") {
    const fresh = await quoteV1(mirror, BigInt(expectation.amountIn), [expectation.tokenIn, expectation.whbar]);
    const slipped = checkSlippage(fresh, BigInt(expectation.minOut));
    if (slipped) throw new StepRefused(slipped);
  }
  if (countsTowardLimit > 0n) {
    const over = checkLimits({ amountTinybar: countsTowardLimit, ledger: await loadLedger(deps.store, owner.ownerId), now: Date.now(), limits: await loadLimits(deps.store, owner.ownerId) });
    if (over) throw new StepRefused(over);
  }
  if (finding.network !== "testnet") throw new StepRefused({ code: "key_type", params: {} });
}

/** HBAR value leaving the account for this step (AC11.1): only the sale counts; fees are shown, not counted. */
function limitValue(expectation: StepExpectation, candidate: Candidate): bigint {
  if (expectation.kind === "swap") return BigInt(candidate.params.quoteTinybar ?? expectation.minOut);
  return 0n;
}

async function waitForRecord(mirror: MirrorClient, txId: string, timeoutMs = 60_000): Promise<MirrorTransaction | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const tx = await mirror.transaction(txId).catch(() => null);
    if (tx) return tx;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return null;
}

function receivedFrom(record: MirrorTransaction, expectation: StepExpectation, owner: string, tokenDecimals: number): Step["received"] {
  if (expectation.kind === "swap") {
    const own = record.transfers.find((t) => t.account === owner);
    const net = BigInt(own?.amount ?? 0);
    const paidFee = record.transaction_id.startsWith(`${owner}-`) ? BigInt(record.charged_tx_fee) : 0n;
    return { amount: (net + paidFee).toString(), unit: "tinybar", tokenId: null, decimals: 8 };
  }
  if (expectation.kind === "claim") {
    const first = expectation.airdrops[0];
    const moved = (record.token_transfers ?? []).filter((t) => t.account === owner && t.token_id === first?.tokenId).reduce((sum, t) => sum + BigInt(t.amount), 0n);
    return { amount: moved.toString(), unit: "token", tokenId: first?.tokenId ?? null, decimals: tokenDecimals };
  }
  return null;
}

async function loadOwned(deps: DecisionDeps, owner: SessionOwner, decisionId: string): Promise<{ row: DecisionRow; steps: StepRow[] } | null> {
  const [row] = await deps.store.db.select().from(decisions).where(and(eq(decisions.id, decisionId), eq(decisions.ownerId, owner.ownerId))).limit(1);
  if (!row) return null;
  const steps = await deps.store.db.select().from(stepsTable).where(eq(stepsTable.decisionId, decisionId));
  return { row, steps };
}

export async function buildNextStep(deps: DecisionDeps, owner: SessionOwner, decisionId: string): Promise<BuiltStep | { refused: Refusal } | { conflict: string }> {
  const loaded = await loadOwned(deps, owner, decisionId);
  if (!loaded) return { conflict: "No such proposal." };
  const { row, steps } = loaded;
  const finding = row.finding as Finding;
  const candidate = finding.candidates.find((c) => c.id === row.candidateId);
  if (!candidate) return { conflict: "This proposal has nothing to sign." };
  const plan = planFor(finding, candidate);
  const done = steps.filter((s) => s.state === "succeeded").length;
  if (plan.length === 0 || done >= plan.length) return { conflict: "Nothing left to sign." };
  if (steps.some((s) => IN_FLIGHT.includes(s.state as DecisionState) && s.state !== "awaiting_signature")) return { conflict: "A step is already on its way." };
  if (!["proposed", "succeeded", "building", "awaiting_signature", "expired", "declined"].includes(row.state)) return { conflict: "This proposal can't be approved now." };
  if (done === 0 && row.expiresAt < new Date()) return { refused: { code: "stale", params: { minutes: String(PROPOSAL_TTL_MINUTES) } } };

  const expectation = plan[done];
  if (!expectation) return { conflict: "Nothing left to sign." };
  const acct = hashAccount(owner.accountId, owner.acctSalt);
  try {
    await recheck(expectation, finding, owner, deps, limitValue(expectation, candidate));
  } catch (error) {
    if (!(error instanceof StepRefused)) throw error;
    await deps.store.db.update(decisions).set({ state: done > 0 ? "partial" : "refused", refusal: error.refusal }).where(eq(decisions.id, row.id));
    await deps.audit.write("scout", draft({ t: "refused", d: row.id, acct, kind: finding.kind, code: error.refusal.code, model: "code", why: `Re-check before step ${done + 1} failed.` }));
    return { refused: error.refusal };
  }

  for (const stale of steps.filter((s) => s.state === "awaiting_signature")) {
    await deps.store.db.update(stepsTable).set({ state: "expired", result: stamp(stale, "expired") }).where(eq(stepsTable.id, stale.id));
  }

  const tx = buildStep(expectation, { owner: owner.accountId, ownerEvm: owner.evmAddress ?? "", decisionId: row.id, nodeAccountId: deps.config.nodeAccountId });
  const check = verifyTransaction(tx, expectation, verifyContext(row.id, owner));
  if (!check.ok) throw new Error(`Built transaction failed its own verifier: ${check.problems.join("; ")}`);
  const bytes = tx.toBytes();
  const alreadyApproved = (await deps.store.db.select({ id: hcsRecords.id }).from(hcsRecords).where(and(eq(hcsRecords.decisionId, row.id), eq(hcsRecords.type, "approved"))).limit(1)).length > 0;
  if (!alreadyApproved) {
    await deps.audit.write("scout", draft({ t: "approved", d: row.id, acct, kind: finding.kind, action: candidate.id, amt: candidate.params.amountIn ?? null, min: candidate.params.amountOutMin ?? null, owner: true }));
  }
  const validStart = Number(tx.transactionId?.validStart?.seconds ?? 0);
  const validUntil = validStart + tx.transactionValidDuration;
  const stepId = `stp_${randomUUID()}`;
  const attempt = steps.filter((s) => s.ordinal === done).length;
  await deps.store.db.insert(stepsTable).values({
    id: stepId,
    decisionId: row.id,
    ownerId: owner.ownerId,
    ordinal: done,
    kind: expectation.kind,
    idempotencyKey: `${row.id}:${done}:${attempt}`,
    bodyBytes: Buffer.from(bytes).toString("base64"),
    txId: tx.transactionId?.toString() ?? null,
    validUntil: new Date(validUntil * 1000),
    signingPath: "sign_then_submit",
    state: "awaiting_signature",
    minOut: expectation.kind === "swap" ? expectation.minOut : null,
    result: stamp(undefined, "awaiting_signature"),
  });
  await deps.store.db.update(decisions).set({ state: "awaiting_signature" }).where(eq(decisions.id, row.id));
  const [inserted] = await deps.store.db.select().from(stepsTable).where(eq(stepsTable.id, stepId));
  if (!inserted) throw new Error("Step insert failed");
  return { decisionId: row.id, step: stepFromRow(inserted), stepCount: plan.length, transactionBytes: Buffer.from(bytes).toString("base64"), validUntil };
}

export async function submitSignedStep(deps: DecisionDeps, owner: SessionOwner, stepId: string, signatureMap: string): Promise<StepResult | { refused: Refusal } | { conflict: string }> {
  const [step] = await deps.store.db.select().from(stepsTable).where(and(eq(stepsTable.id, stepId), eq(stepsTable.ownerId, owner.ownerId))).limit(1);
  if (!step || !step.bodyBytes) return { conflict: "No such step." };
  if (step.state !== "awaiting_signature") return { conflict: "This step was already handled. Rell won't send it twice." };
  const loaded = await loadOwned(deps, owner, step.decisionId);
  if (!loaded) return { conflict: "No such proposal." };
  const { row } = loaded;
  const finding = row.finding as Finding;
  const candidate = finding.candidates.find((c) => c.id === row.candidateId);
  if (!candidate) return { conflict: "This proposal has nothing to sign." };
  const expectation = planFor(finding, candidate)[step.ordinal];
  if (!expectation) return { conflict: "Step is outside the plan." };
  const acct = hashAccount(owner.accountId, owner.acctSalt);
  const setStep = async (state: DecisionState, extra: Partial<typeof stepsTable.$inferInsert> = {}): Promise<void> => {
    const [current] = await deps.store.db.select().from(stepsTable).where(eq(stepsTable.id, step.id));
    await deps.store.db.update(stepsTable).set({ ...extra, state, result: stamp(current, state) }).where(eq(stepsTable.id, step.id));
  };

  if (step.validUntil && step.validUntil < new Date()) {
    await setStep("expired");
    return { refused: { code: "stale", params: { minutes: "3" } } };
  }

  const mirror = new MirrorClient(owner.network);
  const account = await mirror.account(owner.accountId);
  const publicKey = publicKeyFromMirror(account.key);
  const tx = decodeTransaction(Buffer.from(step.bodyBytes, "base64"));
  const ctx = verifyContext(row.id, owner);
  const signatureAttached = publicKey ? attachOwnerSignature(tx, signatureMap, publicKey) : false;
  const verification = signatureAttached ? verifyTransaction(tx, expectation, ctx) : null;
  if (!signatureAttached || !verification?.ok) {
    const pairs = decodeSignatureMap(signatureMap);
    console.error(JSON.stringify({
      level: "warn",
      message: "signed step verification failed",
      stepId,
      publicKeyFound: publicKey !== null,
      signatureAttached,
      signaturePairs: pairs.map((pair) => ({ prefixLength: pair.prefix.length, signatureLength: pair.signature.length, prefixMatches: publicKey ? Buffer.from(publicKey.toBytesRaw()).subarray(0, pair.prefix.length).equals(Buffer.from(pair.prefix)) : false })),
      verifierProblems: verification && !verification.ok ? verification.problems : [],
    }));
    await setStep("failed", { errorCode: "tx_mismatch" });
    await deps.store.db.update(decisions).set({ state: step.ordinal > 0 ? "partial" : "refused", refusal: { code: "tx_mismatch", params: {} } }).where(eq(decisions.id, row.id));
    await deps.audit.write("scout", draft({ t: "refused", d: row.id, acct, kind: finding.kind, code: "tx_mismatch", model: "code" }));
    return { refused: { code: "tx_mismatch", params: {} } };
  }

  await setStep("rechecking");
  const value = limitValue(expectation, candidate);
  try {
    await recheck(expectation, finding, owner, deps, value);
  } catch (error) {
    if (!(error instanceof StepRefused)) throw error;
    await setStep("failed", { errorCode: error.refusal.code });
    await deps.store.db.update(decisions).set({ state: step.ordinal > 0 ? "partial" : "refused", refusal: error.refusal }).where(eq(decisions.id, row.id));
    await deps.audit.write("scout", draft({ t: "refused", d: row.id, acct, kind: finding.kind, code: error.refusal.code, model: "code", why: "Re-check after signing failed. Nothing sent." }));
    return { refused: error.refusal };
  }

  const txId = tx.transactionId?.toString() ?? "";
  await deps.store.db.transaction(async (db) => {
    await db.update(stepsTable).set({ state: "submitted", txId }).where(eq(stepsTable.id, step.id));
    if (value > 0n) await db.insert(spendLedger).values({ id: `spd_${randomUUID()}`, ownerId: owner.ownerId, stepId: step.id, hbarValue: value.toString() });
  });
  await setStep("submitted", { txId });
  await deps.store.db.update(decisions).set({ state: "submitted" }).where(eq(decisions.id, row.id));
  await deps.audit.write("scout", draft({ t: "submitted", d: row.id, acct, kind: finding.kind, action: expectation.kind, tx: txId }));

  const client = owner.network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  try {
    await tx.execute(client);
  } catch (error) {
    console.error(JSON.stringify({ level: "warn", message: "submit raised; reconciling by transaction ID", txId, error: error instanceof Error ? error.message : String(error) }));
  } finally {
    client.close();
  }
  return settle(deps, owner, step.id);
}

/** Reads the outcome from the mirror node and records it. Safe to call again for unknown steps. */
export async function settle(deps: DecisionDeps, owner: SessionOwner, stepId: string): Promise<StepResult> {
  const [step] = await deps.store.db.select().from(stepsTable).where(eq(stepsTable.id, stepId));
  if (!step?.txId) throw new Error("Step has no transaction ID");
  const loaded = await loadOwned(deps, owner, step.decisionId);
  if (!loaded) throw new Error("Decision vanished");
  const { row } = loaded;
  const finding = row.finding as Finding;
  const candidate = finding.candidates.find((c) => c.id === row.candidateId);
  const plan = candidate ? planFor(finding, candidate) : [];
  const expectation = plan[step.ordinal];
  const acct = hashAccount(owner.accountId, owner.acctSalt);
  const mirror = new MirrorClient(owner.network);
  const record = await waitForRecord(mirror, step.txId);

  let stepState: DecisionState;
  let decisionState: DecisionState;
  if (!record) {
    const expired = step.validUntil !== null && step.validUntil.getTime() + 60_000 < Date.now();
    stepState = expired ? "expired" : "unknown";
    decisionState = stepState;
    if (expired) {
      await deps.store.db.update(spendLedger).set({ reversedAt: new Date() }).where(eq(spendLedger.stepId, step.id));
      await deps.audit.write("scout", draft({ t: "expired", d: row.id, acct, kind: finding.kind, tx: step.txId }));
    }
  } else if (record.result === "SUCCESS") {
    stepState = "succeeded";
    decisionState = step.ordinal + 1 >= plan.length ? "done" : "succeeded";
  } else {
    stepState = "failed";
    decisionState = step.ordinal > 0 ? "partial" : "failed";
    await deps.store.db.update(spendLedger).set({ reversedAt: new Date() }).where(eq(spendLedger.stepId, step.id));
  }

  const tokenDecimals = finding.data.kind === "airdrop" ? finding.data.token.decimals : 0;
  const received = record && expectation && record.result === "SUCCESS" ? receivedFrom(record, expectation, owner.accountId, tokenDecimals) : null;
  const result = { ...stamp(step, stepState), ...(received ? { received } : {}) };
  await deps.store.db.update(stepsTable).set({ state: stepState, result, feeCharged: record ? String(record.charged_tx_fee) : null, errorCode: record && record.result !== "SUCCESS" ? record.result : null }).where(eq(stepsTable.id, step.id));
  await deps.store.db.update(decisions).set({ state: decisionState }).where(eq(decisions.id, row.id));
  if (record) {
    await deps.audit.write(
      "scout",
      draft({
        t: record.result === "SUCCESS" ? "executed" : "failed",
        d: row.id,
        acct,
        kind: finding.kind,
        action: expectation?.kind ?? null,
        amt: received?.amount ?? null,
        min: step.minOut,
        code: record.result === "SUCCESS" ? null : record.result,
        tx: step.txId,
        why: record.result === "SUCCESS" ? null : `Fee ${formatHbar(BigInt(record.charged_tx_fee), "exact")} HBAR.`,
      }),
    );
  }

  const fresh = await loadOwned(deps, owner, row.id);
  if (!fresh) throw new Error("Decision vanished");
  const decision = decisionFromRow(fresh.row, fresh.steps, (fresh.row.scout as { hcsSequence?: number } | null)?.hcsSequence ?? null);
  const [updated] = fresh.steps.filter((s) => s.id === step.id);
  if (!updated) throw new Error("Step vanished");
  const next = decisionState === "succeeded" ? plan[step.ordinal + 1] : undefined;
  return { decision, step: stepFromRow(updated), next: next ? { ordinal: step.ordinal + 1, kind: next.kind } : null };
}

const signatureBody = z
  .object({ signatureMap: z.string().min(1).optional(), signedTransaction: z.string().min(1).optional() })
  .refine((b) => b.signatureMap !== undefined || b.signedTransaction !== undefined);

export function registerSteps(app: Hono<AppEnv>, deps: DecisionDeps): void {
  const auth = requireOwner(deps.store);

  app.post("/api/decisions/:id/steps/next", auth, async (c) => {
    if (deps.config.killSwitch) return apiError(c, 503, "kill_switch", "Rell has paused all actions. Checking still works.");
    const result = await buildNextStep(deps, c.get("owner"), c.req.param("id"));
    if ("conflict" in result) return apiError(c, 409, "conflict", result.conflict);
    if ("refused" in result) return apiError(c, 422, result.refused.code, "Refused before signing. Nothing moved.");
    return c.json(result);
  });

  app.post("/api/steps/:id/signature", auth, async (c) => {
    if (deps.config.killSwitch) return apiError(c, 503, "kill_switch", "Rell has paused all actions. Checking still works.");
    const parsed = signatureBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_request", "Missing signature.");
    try {
      let signatureMap = parsed.data.signatureMap ?? "";
      if (parsed.data.signedTransaction) {
        const [step] = await deps.store.db.select().from(stepsTable).where(eq(stepsTable.id, c.req.param("id"))).limit(1);
        const built = step?.bodyBytes ? decodeTransaction(Buffer.from(step.bodyBytes, "base64")).signableNodeBodyBytesList[0]?.signableTransactionBodyBytes : undefined;
        const extracted = signatureMapFromSignedTransaction(parsed.data.signedTransaction);
        if (!built || Buffer.compare(Buffer.from(built), Buffer.from(extracted.bodyBytes)) !== 0) {
          return apiError(c, 422, "tx_mismatch", "The signed transaction didn't match what you saw.");
        }
        signatureMap = extracted.signatureMap;
      }
      const result = await submitSignedStep(deps, c.get("owner"), c.req.param("id"), signatureMap);
      if ("conflict" in result) return apiError(c, 409, "conflict", result.conflict);
      if ("refused" in result) return apiError(c, 422, result.refused.code, "Refused after signing. Nothing sent.");
      return c.json(result);
    } catch (error) {
      if (error instanceof Error && /duplicate key|steps_one_in_flight/.test(error.message)) return apiError(c, 409, "conflict", "Another step is already on its way.");
      throw error;
    }
  });

  app.post("/api/steps/:id/wallet-submitted", auth, async (c) => {
    const owner = c.get("owner");
    const parsed = z.object({ txId: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_request", "Missing transaction ID.");
    const [step] = await deps.store.db.select().from(stepsTable).where(and(eq(stepsTable.id, c.req.param("id")), eq(stepsTable.ownerId, owner.ownerId))).limit(1);
    if (!step) return apiError(c, 404, "not_found", "No such step.");
    if (step.state !== "awaiting_signature") return apiError(c, 409, "conflict", "This step was already handled. Rell won't send it twice.");
    if (step.txId !== parsed.data.txId) return apiError(c, 422, "tx_mismatch", "The wallet sent a different transaction than the one Rell built.");
    const loaded = await loadOwned(deps, owner, step.decisionId);
    if (!loaded) return apiError(c, 404, "not_found", "No such proposal.");
    const finding = loaded.row.finding as Finding;
    const candidate = finding.candidates.find((cand) => cand.id === loaded.row.candidateId);
    const expectation = candidate ? planFor(finding, candidate)[step.ordinal] : undefined;
    const value = expectation && candidate ? limitValue(expectation, candidate) : 0n;
    await deps.store.db.transaction(async (db) => {
      await db.update(stepsTable).set({ state: "submitted", signingPath: "wallet_executes", result: stamp(step, "submitted") }).where(eq(stepsTable.id, step.id));
      if (value > 0n) await db.insert(spendLedger).values({ id: `spd_${randomUUID()}`, ownerId: owner.ownerId, stepId: step.id, hbarValue: value.toString() });
    });
    await deps.store.db.update(decisions).set({ state: "submitted" }).where(eq(decisions.id, step.decisionId));
    await deps.audit.write(
      "scout",
      draft({ t: "submitted", d: step.decisionId, acct: hashAccount(owner.accountId, owner.acctSalt), kind: finding.kind, action: expectation?.kind ?? null, tx: step.txId, why: "Wallet sent it. Rell could not re-check after signing.", extra: { path: "wallet_executes" } }),
    );
    return c.json(await settle(deps, owner, step.id));
  });

  app.get("/api/steps/:id", auth, async (c) => {
    const owner = c.get("owner");
    const [step] = await deps.store.db.select().from(stepsTable).where(and(eq(stepsTable.id, c.req.param("id")), eq(stepsTable.ownerId, owner.ownerId))).limit(1);
    if (!step) return apiError(c, 404, "not_found", "No such step.");
    if (step.state === "unknown") return c.json(await settle(deps, owner, step.id));
    return c.json({ step: stepFromRow(step), decisions: await listDecisions(deps.store, owner) });
  });
}
