import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AuthChallenge, AuthSession, Network } from "@rell/core";
import { authChallenges, owners, sessions } from "@rell/db";
import { MirrorClient, NotFoundError, publicKeyFromMirror, verifyMessageSignature } from "@rell/hedera";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { AppEnv } from "./app.ts";
import type { Config } from "./config.ts";
import { ACCOUNT_ID, RateLimiter, apiError, clientIp } from "./http.ts";
import type { Store } from "./store.ts";

export const SESSION_COOKIE = "rell_session";
const CHALLENGE_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 24 * 60 * 60_000;

export interface SessionOwner {
  ownerId: string;
  accountId: string;
  network: Network;
  evmAddress: string | null;
  keyType: string;
  acctSalt: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** ASCII only: HIP-820 prefixes the JavaScript string length, which equals the byte length for ASCII. */
export function challengeMessage(accountId: string, network: Network, nonce: string, expiresAt: Date): string {
  return [
    "Rell sign-in",
    `Account: ${accountId}`,
    `Network: Hedera ${network}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt.toISOString()}`,
    "Signing this moves nothing.",
  ].join("\n");
}

const challengeBody = z.object({ accountId: z.string().regex(ACCOUNT_ID), network: z.enum(["testnet", "mainnet"]) });
const verifyBody = z.object({
  challengeId: z.string().min(1),
  accountId: z.string().regex(ACCOUNT_ID),
  signatureMap: z.string().min(1),
  acceptedPublicTrail: z.boolean(),
});

export async function sessionOwner(c: Context<AppEnv>, store: Store): Promise<SessionOwner | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const rows = await store.db
    .select({ owner: owners })
    .from(sessions)
    .innerJoin(owners, eq(owners.id, sessions.ownerId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    ownerId: row.owner.id,
    accountId: row.owner.accountId,
    network: row.owner.network as Network,
    evmAddress: row.owner.evmAddress,
    keyType: row.owner.keyType,
    acctSalt: row.owner.acctSalt,
  };
}

export function requireOwner(store: Store): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const owner = await sessionOwner(c, store);
    if (!owner) return apiError(c, 401, "unauthorized", "Connect your wallet and sign the free message first.");
    c.set("owner", owner);
    await next();
  };
}

export function registerAuth(app: Hono<AppEnv>, config: Config, store: Store): void {
  const limiter = new RateLimiter(10, 60_000);

  app.post("/api/auth/challenge", async (c) => {
    if (!limiter.allow(`challenge:${clientIp(c)}`)) return apiError(c, 429, "rate_limited", "Too many attempts. Try again in a minute.");
    const parsed = challengeBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_account", "Use an account ID like 0.0.1234567.");
    const { accountId, network } = parsed.data;
    const nonce = randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
    const message = challengeMessage(accountId, network, nonce, expiresAt);
    const id = `chl_${randomUUID()}`;
    await store.db.insert(authChallenges).values({ id, accountId, network, nonce, message, expiresAt });
    return c.json({ challengeId: id, message, expiresAt: expiresAt.toISOString() } satisfies AuthChallenge);
  });

  app.post("/api/auth/verify", async (c) => {
    const parsed = verifyBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError(c, 400, "invalid_request", "Missing challenge or signature.");
    const { challengeId, accountId, signatureMap, acceptedPublicTrail } = parsed.data;
    if (!acceptedPublicTrail) return apiError(c, 400, "invalid_request", "Rell writes its decisions to a public Hedera topic. Accept that to continue.");

    const [challenge] = await store.db
      .update(authChallenges)
      .set({ usedAt: new Date() })
      .where(and(eq(authChallenges.id, challengeId), eq(authChallenges.accountId, accountId), isNull(authChallenges.usedAt), gt(authChallenges.expiresAt, new Date())))
      .returning();
    if (!challenge) return apiError(c, 400, "stale", "That sign-in request expired. Try again.");

    const network = challenge.network as Network;
    let account;
    try {
      account = await new MirrorClient(network).account(accountId);
    } catch (error) {
      if (error instanceof NotFoundError) return apiError(c, 404, "not_found", `No account ${accountId} on ${network}.`);
      throw error;
    }
    const publicKey = publicKeyFromMirror(account.key);
    if (!publicKey) return apiError(c, 403, "key_type", "This account needs more than one signature. Rell can look, not act.");
    if (!verifyMessageSignature(challenge.message, signatureMap, publicKey)) {
      return apiError(c, 403, "not_owner", "That signature doesn't match this account's key.");
    }

    const existing = await store.db.select().from(owners).where(eq(owners.accountId, accountId)).limit(1);
    const ownerId = existing[0]?.id ?? `own_${randomUUID()}`;
    const now = new Date();
    if (existing[0]) {
      await store.db.update(owners).set({ verifiedAt: now, keyType: account.key?._type ?? "NONE", evmAddress: account.evm_address, acceptedPublicTrailAt: now }).where(eq(owners.id, ownerId));
    } else {
      await store.db.insert(owners).values({
        id: ownerId,
        accountId,
        network,
        evmAddress: account.evm_address,
        keyType: account.key?._type ?? "NONE",
        verifiedAt: now,
        acctSalt: randomBytes(16).toString("hex"),
        acceptedPublicTrailAt: now,
      });
    }
    const token = randomBytes(32).toString("base64url");
    await store.db.insert(sessions).values({ id: `ses_${randomUUID()}`, ownerId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + SESSION_TTL_MS) });
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: "Lax",
      path: "/",
      maxAge: SESSION_TTL_MS / 1000,
    });
    return c.json({ accountId, network, evmAddress: account.evm_address, verifiedAt: now.toISOString() } satisfies AuthSession);
  });

  app.get("/api/auth/session", async (c) => {
    const owner = await sessionOwner(c, store);
    if (!owner) return apiError(c, 401, "unauthorized", "Not signed in.");
    return c.json({ accountId: owner.accountId, network: owner.network, evmAddress: owner.evmAddress, verifiedAt: new Date().toISOString() } satisfies AuthSession);
  });

  app.post("/api/auth/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await store.db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });
}
