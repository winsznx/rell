import { describe, expect, it } from "vitest";
import { verifyAudit } from "../src/audit-verify.ts";
import type { AuditRecord } from "../src/hcs.ts";
import { MirrorClient, type MirrorTransaction } from "../src/mirror.ts";

const SCOUT = "uaid:aid:x;uid=0;registry=self;proto=a2a;nativeId=hedera:testnet:0.0.100";
const CHECKER = "uaid:aid:y;uid=0;registry=self;proto=a2a;nativeId=hedera:testnet:0.0.101";
const TX = "0.0.500@1796470157.000000000";

function rec(t: AuditRecord["t"], extra: Partial<AuditRecord> = {}): AuditRecord {
  return { v: 1, t, net: "testnet", d: "dec_1", agent: SCOUT, acct: "sha256:a", kind: "airdrop", action: "claim_swap", asset: "0.0.6", amt: null, min: "100", rules: [], code: null, why: null, in: null, x402: null, tx: null, at: "2026-12-05T12:00:00Z", ...extra };
}

/** Mirror node stand-in: serves the given topic messages and transactions, nothing else. */
class FakeMirror extends MirrorClient {
  constructor(private readonly records: { record: AuditRecord; payer: string }[], private readonly txs: Record<string, MirrorTransaction>) {
    super("testnet", "http://mirror.invalid");
  }
  override async all<K extends string, T>(): Promise<T[]> {
    return this.records.map((r, i) => ({ sequence_number: i + 1, consensus_timestamp: `${1796470000 + i}.0`, payer_account_id: r.payer, message: Buffer.from(JSON.stringify(r.record)).toString("base64") })) as T[];
  }
  override async transaction(txId: string): Promise<MirrorTransaction | null> {
    return this.txs[txId] ?? null;
  }
}

function ledgerTx(result: string, memo = "rell:dec_1"): MirrorTransaction {
  return { transaction_id: "0.0.500-1796470157-000000000", consensus_timestamp: "1796470160.0", name: "CONTRACTCALL", result, charged_tx_fee: 1, memo_base64: Buffer.from(memo).toString("base64"), entity_id: null, transfers: [] };
}

const goodTrail = [
  { record: rec("proposed", { model: "claude-opus-5-5" }), payer: "0.0.100" },
  { record: rec("proposed", { agent: CHECKER, model: "claude-sonnet-5-5", extra: { verdict: "agree" } }), payer: "0.0.101" },
  { record: rec("approved", { owner: true }), payer: "0.0.100" },
  { record: rec("executed", { tx: TX }), payer: "0.0.100" },
];

describe("verifyAudit (T-F12-4)", () => {
  it("passes a complete trail that matches the ledger", async () => {
    // #given
    const mirror = new FakeMirror(goodTrail, { [TX]: ledgerTx("SUCCESS") });
    // #when
    const report = await verifyAudit(mirror, "0.0.9");
    // #then
    expect(report.failures).toEqual([]);
  });

  it("fails a result with no earlier proposal", async () => {
    // #given
    const mirror = new FakeMirror([{ record: rec("executed", { tx: TX }), payer: "0.0.100" }], { [TX]: ledgerTx("SUCCESS") });
    // #then
    expect((await verifyAudit(mirror, "0.0.9")).passed).toBe(false);
  });

  it("fails a model choice that executed without a Checker record", async () => {
    // #given
    const trail = [goodTrail[0], goodTrail[2], goodTrail[3]].filter((x) => x !== undefined);
    const mirror = new FakeMirror(trail, { [TX]: ledgerTx("SUCCESS") });
    // #then
    expect((await verifyAudit(mirror, "0.0.9")).failures.map((f) => f.problem).join()).toMatch(/no Checker record/);
  });

  it("fails a record whose result disagrees with the ledger", async () => {
    // #given
    const mirror = new FakeMirror(goodTrail, { [TX]: ledgerTx("INSUFFICIENT_GAS") });
    // #then
    expect((await verifyAudit(mirror, "0.0.9")).failures.map((f) => f.problem).join()).toMatch(/ledger says INSUFFICIENT_GAS/);
  });

  it("fails a transaction without the decision memo", async () => {
    // #given
    const mirror = new FakeMirror(goodTrail, { [TX]: ledgerTx("SUCCESS", "something else") });
    // #then
    expect((await verifyAudit(mirror, "0.0.9")).failures.map((f) => f.problem).join()).toMatch(/memo/);
  });

  it("fails a record paid by an account other than the agent it names", async () => {
    // #given
    const planted = [...goodTrail.slice(0, 3), { record: rec("executed", { tx: TX }), payer: "0.0.666" }];
    const mirror = new FakeMirror(planted, { [TX]: ledgerTx("SUCCESS") });
    // #then
    expect((await verifyAudit(mirror, "0.0.9")).failures.map((f) => f.problem).join()).toMatch(/paid by 0.0.666/);
  });
});
