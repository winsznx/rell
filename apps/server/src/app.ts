import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { NotFoundError, SourceUnavailableError } from "@rell/hedera";
import { checkAccount } from "./check.ts";
import type { DecisionModel } from "@rell/agents";
import type { Audit } from "./audit.ts";
import { type SessionOwner, registerAuth } from "./auth.ts";
import { registerDecisions } from "./decisions.ts";
import { registerSteps } from "./executor.ts";
import { registerOwnerRoutes } from "./owner-routes.ts";
import { registerPublic } from "./public-routes.ts";
import type { Telegram } from "./telegram.ts";
import type { Config } from "./config.ts";
import { ACCOUNT_ID, RateLimiter, apiError, clientIp, parseNetwork } from "./http.ts";
import type { Store } from "./store.ts";

export type AppEnv = { Variables: { requestId: string; owner: SessionOwner } };

export interface AppDeps {
  config: Config;
  store: Store;
  audit: Audit;
  model: DecisionModel;
  telegram: Telegram;
}

export function createApp({ config, store, audit, model, telegram }: AppDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const checkLimiter = new RateLimiter(20, 60_000);

  app.use("*", async (c, next) => {
    c.set("requestId", randomUUID());
    await next();
  });
  app.use("/api/*", cors({ origin: config.webOrigins, credentials: true, allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"] }));

  app.get("/healthz", (c) => c.json({ ok: true, network: config.network, at: new Date().toISOString() }));

  app.get("/api/check/:accountId", async (c) => {
    const accountId = c.req.param("accountId");
    if (!ACCOUNT_ID.test(accountId)) return apiError(c, 400, "invalid_account", "Use an account ID like 0.0.1234567.");
    const network = parseNetwork(c.req.query("network"));
    if (!network) return apiError(c, 400, "invalid_request", "Network must be testnet or mainnet.");
    if (!checkLimiter.allow(clientIp(c))) return apiError(c, 429, "rate_limited", "Too many checks. Try again in a minute.");
    const started = Date.now();
    try {
      const result = await checkAccount(accountId, { network });
      if (!result.exists) return apiError(c, 404, "not_found", `No account ${accountId} on ${network}.`);
      await store.recordScan(result, Date.now() - started);
      return c.json(result);
    } catch (error) {
      if (error instanceof NotFoundError) return apiError(c, 404, "not_found", `No account ${accountId} on ${network}.`);
      if (error instanceof SourceUnavailableError) return apiError(c, 503, "source_unavailable", "Can't reach Hedera's public data. Nothing changed.");
      throw error;
    }
  });

  registerAuth(app, config, store);
  const deps = { config, store, audit, model, telegram };
  registerDecisions(app, deps);
  registerSteps(app, deps);
  registerOwnerRoutes(app, deps);
  telegram.register(app);
  registerPublic(app, config, store);

  app.onError((error, c) => {
    console.error(JSON.stringify({ level: "error", requestId: c.get("requestId"), message: error.message, stack: error.stack }));
    return apiError(c, 500, "internal", "Something went wrong on Rell's side. Nothing moved.");
  });

  return app;
}
