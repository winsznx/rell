import { randomUUID } from "node:crypto";
import type { AgentsResponse, AuditResponse, AuditRow, DependencyStatus, HcsRecordType, ProofEntry, ProofResponse, StatusResponse } from "@rell/core";
import { healthChecks } from "@rell/db";
import { MirrorClient, computeUaid, fetchJson, identityInput, quoteV1, readHbarx, readTopic, registryFor, saucerswapTokens, verifyAudit } from "@rell/hedera";
import type { Hono } from "hono";
import type { AppEnv } from "./app.ts";
import type { Config } from "./config.ts";
import type { Store } from "./store.ts";

const CACHE_MS = 60_000;

function memo<T>(load: () => Promise<T>): () => Promise<T> {
  let at = 0;
  let value: Promise<T> | null = null;
  return () => {
    if (!value || Date.now() - at > CACHE_MS) {
      at = Date.now();
      value = load().catch((error: unknown) => {
        value = null;
        throw error;
      });
    }
    return value;
  };
}

async function timed(dependency: string, probe: () => Promise<string | null>): Promise<DependencyStatus> {
  const started = Date.now();
  try {
    const detail = await probe();
    const latencyMs = Date.now() - started;
    return { dependency, status: latencyMs > 5000 ? "degraded" : "up", latencyMs, detail, checkedAt: new Date().toISOString() };
  } catch (error) {
    return { dependency, status: "down", latencyMs: null, detail: error instanceof Error ? error.message.slice(0, 160) : "unreachable", checkedAt: new Date().toISOString() };
  }
}

export function registerPublic(app: Hono<AppEnv>, config: Config, store: Store): void {
  const network = config.network;
  const mirror = new MirrorClient(network);
  const builderAccounts = (process.env.BUILDER_ACCOUNTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

  const audit = memo(async (): Promise<AuditResponse> => {
    if (!config.hcsTopicId) return { topicId: null, network, rows: [], verification: null };
    const [messages, report] = await Promise.all([readTopic(mirror, config.hcsTopicId), verifyAudit(mirror, config.hcsTopicId)]);
    const failing = new Map(report.failures.map((f) => [f.sequence, f.problem]));
    const rows: AuditRow[] = messages.map((m) => ({
      topicId: config.hcsTopicId ?? "",
      sequence: m.sequence,
      type: (m.record?.t as HcsRecordType | undefined) ?? "unknown",
      decisionId: m.record?.d ?? null,
      agent: m.record?.agent ?? null,
      payer: m.payer,
      payload: m.record ? (m.record as unknown as Record<string, unknown>) : null,
      consensusAt: new Date(Number(m.consensusAt.split(".")[0]) * 1000).toISOString(),
      verified: !failing.has(m.sequence),
      problem: failing.get(m.sequence) ?? null,
    }));
    return { topicId: config.hcsTopicId, network, rows: rows.reverse(), verification: { passed: report.passed, checked: report.checked, failures: report.failures } };
  });

  const status = memo(async (): Promise<StatusResponse> => {
    const registry = registryFor(network);
    const dependencies = await Promise.all([
      timed(`Mirror node (${network})`, async () => {
        await mirror.get("/api/v1/network/exchangerate");
        return null;
      }),
      timed("Mirror node (mainnet, read only)", async () => {
        await new MirrorClient("mainnet").get("/api/v1/network/exchangerate");
        return null;
      }),
      timed(`SaucerSwap API (${network})`, async () => `${(await saucerswapTokens(network)).size} tokens`),
      timed(`SaucerSwap V1 quote path (${network})`, async () => {
        const out = await quoteV1(mirror, 100_000_000n, [registry.whbarToken, registry.sauce]);
        return `1 HBAR quotes ${out.toString()} SAUCE base units`;
      }),
      timed("Stader pause flag (mainnet reading)", async () => {
        const hbarx = await readHbarx();
        return hbarx.paused ? "paused" : "not paused";
      }),
      timed("Model", async () => {
        if (!config.modelApiKey) throw new Error("No model key configured, so nothing is proposed");
        return `Scout ${config.scoutModel}, Checker ${config.checkerModel}`;
      }),
      timed("Audit topic", async () => {
        if (!config.hcsTopicId) throw new Error("No topic configured");
        await mirror.get(`/api/v1/topics/${config.hcsTopicId}`);
        return config.hcsTopicId;
      }),
      timed("x402 facilitator", async () => {
        if (!process.env.X402_FACILITATOR_URL) throw new Error("Not configured in this build");
        await fetchJson(`${process.env.X402_FACILITATOR_URL}/supported`, {}, "x402");
        return null;
      }),
    ]);
    await store.db.insert(healthChecks).values(dependencies.map((d) => ({ id: `hc_${randomUUID()}`, dependency: d.dependency, status: d.status, latencyMs: d.latencyMs, detail: d.detail })));
    return { dependencies };
  });

  const proof = memo(async (): Promise<ProofResponse> => {
    if (!config.hcsTopicId) return { network, builderAccounts, entries: [], totals: { builder: {}, others: {} } };
    const messages = await readTopic(mirror, config.hcsTopicId);
    const entries: ProofEntry[] = [];
    for (const m of messages) {
      const record = m.record;
      if (!record || (record.t !== "executed" && record.t !== "failed") || !record.tx) continue;
      const tx = await mirror.transaction(record.tx);
      if (!tx) continue;
      const payer = tx.transaction_id.split("-")[0] ?? "";
      entries.push({ txId: record.tx, kind: `${record.kind ?? ""}:${record.action ?? ""}`, network, result: tx.result, consensusAt: new Date(Number(tx.consensus_timestamp.split(".")[0]) * 1000).toISOString(), byBuilder: builderAccounts.includes(payer) });
    }
    const totals: ProofResponse["totals"] = { builder: {}, others: {} };
    for (const e of entries) {
      if (e.result !== "SUCCESS") continue;
      const bucket = e.byBuilder ? totals.builder : totals.others;
      bucket[e.kind] = (bucket[e.kind] ?? 0) + 1;
    }
    return { network, builderAccounts, entries: entries.reverse(), totals };
  });

  app.get("/api/audit", async (c) => c.json(await audit()));
  app.get("/api/status", async (c) => c.json(await status()));
  app.get("/api/proof", async (c) => c.json(await proof()));
  app.get("/api/agents", async (c) => {
    const agents: AgentsResponse["agents"] = [];
    for (const [name, account] of [["scout", config.scout], ["checker", config.checker]] as const) {
      if (!account) continue;
      const input = identityInput(name, account.accountId, network);
      const uaid = await computeUaid(input);
      const messages = config.hcsTopicId ? await readTopic(mirror, config.hcsTopicId, 1).catch(() => []) : [];
      const identity = messages.find((m) => m.record?.t === "identity" && m.record.agent === uaid);
      agents.push({ name: name === "scout" ? "rell-scout" : "rell-checker", accountId: account.accountId, network, uaid, identityInput: { ...input }, identitySequence: identity?.sequence ?? null });
    }
    return c.json({ topicId: config.hcsTopicId, agents } satisfies AgentsResponse);
  });
}
