import { randomUUID } from "node:crypto";
import { PrivateKey } from "@hiero-ledger/sdk";
import type { Network } from "@rell/core";
import { hcsRecords } from "@rell/db";
import { type AgentName, type AuditRecord, HcsWriter, computeUaid, identityInput } from "@rell/hedera";
import { eq } from "drizzle-orm";
import type { Config } from "./config.ts";
import type { Store } from "./store.ts";

export type RecordDraft = Omit<AuditRecord, "v" | "agent" | "net" | "at"> & { net?: Network };

const EMPTY: Omit<RecordDraft, "t"> = {
  d: null,
  acct: null,
  kind: null,
  action: null,
  asset: null,
  amt: null,
  min: null,
  rules: [],
  code: null,
  why: null,
  in: null,
  x402: null,
  tx: null,
};

export function draft(fields: Partial<RecordDraft> & Pick<RecordDraft, "t">): RecordDraft {
  return { ...EMPTY, ...fields };
}

/** Writes every decision record to the HCS topic, keeping a local copy keyed by decision (PRD 17.3). */
export class Audit {
  private constructor(
    private readonly store: Store,
    private readonly writer: HcsWriter | null,
    readonly topicId: string | null,
    readonly network: Network,
    readonly uaids: Record<AgentName, string>,
  ) {}

  static async create(config: Config, store: Store): Promise<Audit> {
    const scout = config.scout;
    const checker = config.checker;
    const uaids = {
      scout: scout ? await computeUaid(identityInput("scout", scout.accountId, config.network)) : "",
      checker: checker ? await computeUaid(identityInput("checker", checker.accountId, config.network)) : "",
    };
    const writer =
      config.hcsTopicId && scout && checker
        ? new HcsWriter(config.network, config.hcsTopicId, [
            { name: "scout", accountId: scout.accountId, key: PrivateKey.fromStringECDSA(scout.key) },
            { name: "checker", accountId: checker.accountId, key: PrivateKey.fromStringECDSA(checker.key) },
          ])
        : null;
    return new Audit(store, writer, config.hcsTopicId, config.network, uaids);
  }

  get available(): boolean {
    return this.writer !== null;
  }

  /** Submits and waits for the receipt. Throws if the topic is unavailable, so callers keep Approve disabled. */
  async write(agent: AgentName, fields: RecordDraft): Promise<{ sequence: number; txId: string }> {
    if (!this.writer || !this.topicId) throw new Error("Audit topic is not configured");
    const record: AuditRecord = { v: 1, net: fields.net ?? this.network, agent: this.uaids[agent], at: new Date().toISOString(), ...fields };
    const id = `hcs_${randomUUID()}`;
    await this.store.db.insert(hcsRecords).values({ id, topicId: this.topicId, type: record.t, decisionId: record.d, agent, payload: record, submittedAt: new Date() });
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const submitted = await this.writer.submit(agent, record);
        await this.store.db.update(hcsRecords).set({ sequence: submitted.sequence, confirmedAt: new Date(), txId: submitted.txId }).where(eq(hcsRecords.id, id));
        return { sequence: submitted.sequence, txId: submitted.txId };
      } catch (error) {
        lastError = error;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("HCS submit failed");
  }
}
