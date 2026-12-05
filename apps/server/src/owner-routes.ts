import { randomBytes, randomUUID } from "node:crypto";
import type { ActivityResponse, ActivityRow, Finding, HoldingsResponse, LimitsChallenge, LimitsResponse, OwnerLimits } from "@rell/core";
import { authChallenges, decisions, hcsRecords, limits as limitsTable, owners, steps as stepsTable } from "@rell/db";
import { MirrorClient, hashAccount, publicKeyFromMirror, verifyMessageSignature } from "@rell/hedera";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./app.ts";
import { draft } from "./audit.ts";
import { requireOwner } from "./auth.ts";
import { type DecisionDeps, loadLimits } from "./decisions.ts";
import { apiError } from "./http.ts";

const TINYBAR = 100_000_000n;
const integer = z.string().regex(/^\d+$/);

/** Ranges the owner may set (PRD 9.9): shortfall 0.3 to 3.0%, price move up to 5%. */
export const limitsSchema = z
  .object({
    perActionTinybar: integer,
    perDayTinybar: integer,
    reserveFloorTinybar: integer,
    maxImpactBps: z.number().int().min(10).max(500),
    slippageBps: z.number().int().min(30).max(300),
  })
  .refine((l) => BigInt(l.perActionTinybar) >= TINYBAR, { message: "Most per action must be at least 1 HBAR." })
  .refine((l) => BigInt(l.perDayTinybar) >= BigInt(l.perActionTinybar), { message: "Most per day can't be less than most per action." })
  .refine((l) => BigInt(l.reserveFloorTinybar) >= 20n * TINYBAR, { message: "Always keep must be at least 20 HBAR." });

function hbarText(tinybar: string): string {
  const value = BigInt(tinybar);
  const whole = value / TINYBAR;
  const frac = (value % TINYBAR).toString().padStart(8, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

export function limitsMessage(accountId: string, limits: OwnerLimits, nonce: string): string {
  return [
    "Rell limits",
    `Account: ${accountId}`,
    `Most per action: ${hbarText(limits.perActionTinybar)} HBAR`,
    `Most per day: ${hbarText(limits.perDayTinybar)} HBAR`,
    `Always keep: ${hbarText(limits.reserveFloorTinybar)} HBAR`,
    `Max price move: ${(limits.maxImpactBps / 100).toFixed(2)}%`,
    `Max shortfall: ${(limits.slippageBps / 100).toFixed(2)}%`,
    `Nonce: ${nonce}`,
    "Signing this moves nothing.",
  ].join("\n");
}

export function registerOwnerRoutes(app: Hono<AppEnv>, deps: DecisionDeps): void {
  const auth = requireOwner(deps.store);
  const db = deps.store.db;

  app.get("/api/limits", auth, async (c) => {
    const owner = c.get("owner");
    const [row] = await db.select().from(limitsTable).where(eq(limitsTable.ownerId, owner.ownerId)).limit(1);
    return c.json({ limits: await loadLimits(deps.store, owner.ownerId), updatedAt: row?.updatedAt.toISOString() ?? null, signedMessage: row?.signedMessage ?? null } satisfies LimitsResponse);
  });

  app.post("/api/limits/challenge", auth, async (c) => {
    const owner = c.get("owner");
    const parsed = limitsSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_request", parsed.error.issues[0]?.message ?? "Check the limits.");
    const nonce = randomBytes(12).toString("hex");
    const message = limitsMessage(owner.accountId, parsed.data, nonce);
    const id = `chl_${randomUUID()}`;
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    await db.insert(authChallenges).values({ id, accountId: owner.accountId, network: owner.network, nonce, message, expiresAt });
    return c.json({ challengeId: id, message, expiresAt: expiresAt.toISOString() } satisfies LimitsChallenge);
  });

  app.put("/api/limits", auth, async (c) => {
    const owner = c.get("owner");
    const body = z.object({ challengeId: z.string(), limits: limitsSchema, signatureMap: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return apiError(c, 400, "invalid_request", body.error.issues[0]?.message ?? "Check the limits.");
    const [challenge] = await db
      .update(authChallenges)
      .set({ usedAt: new Date() })
      .where(and(eq(authChallenges.id, body.data.challengeId), eq(authChallenges.accountId, owner.accountId), isNull(authChallenges.usedAt), gt(authChallenges.expiresAt, new Date())))
      .returning();
    if (!challenge) return apiError(c, 400, "stale", "That request expired. Try again.");
    if (challenge.message !== limitsMessage(owner.accountId, body.data.limits, challenge.nonce)) return apiError(c, 400, "tx_mismatch", "The signed limits differ from the ones sent.");
    const account = await new MirrorClient(owner.network).account(owner.accountId);
    const key = publicKeyFromMirror(account.key);
    if (!key || !verifyMessageSignature(challenge.message, body.data.signatureMap, key)) return apiError(c, 403, "not_owner", "That signature doesn't match this account's key.");
    const l = body.data.limits;
    const values = { perActionHbar: l.perActionTinybar, perDayHbar: l.perDayTinybar, reserveFloor: l.reserveFloorTinybar, maxImpactBps: l.maxImpactBps, slippageBps: l.slippageBps, signedMessage: challenge.message, updatedAt: new Date() };
    await db.insert(limitsTable).values({ ownerId: owner.ownerId, ...values }).onConflictDoUpdate({ target: limitsTable.ownerId, set: values });
    await deps.audit.write(
      "scout",
      draft({
        t: "limits",
        acct: hashAccount(owner.accountId, owner.acctSalt),
        owner: true,
        extra: { perActionTinybar: l.perActionTinybar, perDayTinybar: l.perDayTinybar, reserveFloorTinybar: l.reserveFloorTinybar, maxImpactBps: String(l.maxImpactBps), slippageBps: String(l.slippageBps) },
      }),
    );
    return c.json({ limits: l, updatedAt: values.updatedAt.toISOString(), signedMessage: challenge.message } satisfies LimitsResponse);
  });

  app.get("/api/activity", auth, async (c) => {
    const owner = c.get("owner");
    const rows = await db.select().from(decisions).where(eq(decisions.ownerId, owner.ownerId)).orderBy(desc(decisions.createdAt)).limit(200);
    const ids = rows.map((r) => r.id);
    const stepRows = ids.length ? await db.select().from(stepsTable).where(inArray(stepsTable.decisionId, ids)) : [];
    const records = ids.length ? await db.select().from(hcsRecords).where(inArray(hcsRecords.decisionId, ids)) : [];
    const out: ActivityRow[] = rows
      .filter((r) => records.some((h) => h.decisionId === r.id))
      .map((r) => ({
        decisionId: r.id,
        kind: (r.finding as Finding).kind,
        action: r.candidateId,
        state: r.state as ActivityRow["state"],
        txIds: stepRows.filter((s) => s.decisionId === r.id && s.txId && ["succeeded", "failed", "unknown", "submitted"].includes(s.state)).map((s) => s.txId as string),
        hcsSequences: records.filter((h) => h.decisionId === r.id && h.sequence !== null).map((h) => h.sequence as number).sort((a, b) => a - b),
        at: r.createdAt.toISOString(),
      }));
    return c.json({ rows: out } satisfies ActivityResponse);
  });

  app.get("/api/holdings", auth, async (c) =>
    c.json({
      network: c.get("owner").network,
      positions: [],
      note: "Stader has no active testnet deployment, so Rell does not deposit into HBARX in this build.",
    } satisfies HoldingsResponse),
  );

  app.post("/api/holdings/exit", auth, (c) => apiError(c, 409, "conflict", "There is no HBARX position to exit in this build."));

  app.delete("/api/me", auth, async (c) => {
    const owner = c.get("owner");
    await db.delete(owners).where(eq(owners.id, owner.ownerId));
    return c.json({ ok: true, note: "Your data is deleted from Rell. Records on the Hedera topic can't be deleted." });
  });
}

