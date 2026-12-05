import { createHash } from "node:crypto";
import { AccountId, Client, PrivateKey, TopicId, TopicMessageSubmitTransaction } from "@hiero-ledger/sdk";
import { createUaid } from "@hashgraphonline/standards-sdk";
import type { Network } from "@rell/core";
import type { MirrorClient } from "./mirror.ts";

export const MAX_RECORD_BYTES = 1024;

export type RecordType =
  | "identity"
  | "limits"
  | "proposed"
  | "refused"
  | "vetoed"
  | "withdrawn"
  | "approved"
  | "declined"
  | "submitted"
  | "executed"
  | "failed"
  | "expired"
  | "paid_data";

/** HCS record schema from PRD 17.3. Short keys keep each record under 1,024 bytes. */
export interface AuditRecord {
  v: 1;
  t: RecordType;
  /** Network of the action this record describes. */
  net: Network;
  d: string | null;
  agent: string;
  acct: string | null;
  kind: string | null;
  action: string | null;
  asset: string | null;
  amt: string | null;
  min: string | null;
  rules: string[];
  code: string | null;
  why: string | null;
  in: string | null;
  x402: string | null;
  tx: string | null;
  /** True when the owner picked a code-allowed option other than the agent's. */
  owner?: boolean;
  /** Model that produced the choice or verdict, when one did. */
  model?: string;
  /** Agent-specific extras for identity and limits records. */
  extra?: Record<string, string>;
  at: string;
}

export type AgentName = "scout" | "checker";

export interface AgentAccount {
  name: AgentName;
  accountId: string;
  key: PrivateKey;
}

export interface IdentityInput {
  registry: string;
  name: string;
  version: string;
  protocol: string;
  nativeId: string;
  skills: number[];
}

export function identityInput(name: AgentName, accountId: string, network: Network): IdentityInput {
  return {
    registry: "self",
    name: `rell-${name}`,
    version: "1.0.0",
    protocol: "a2a",
    nativeId: `hedera:${network}:${accountId}`,
    skills: [],
  };
}

/** HCS-14 `uaid:aid` computed with the reference SDK (PRD 17.4). */
export async function computeUaid(input: IdentityInput): Promise<string> {
  return createUaid(input, { uid: "0", registry: input.registry, proto: input.protocol, nativeId: input.nativeId });
}

/** Salted account hash for the `acct` field (PRD 17.3 privacy note). */
export function hashAccount(accountId: string, salt: string): string {
  return `sha256:${createHash("sha256").update(`${salt}:${accountId}`).digest("hex").slice(0, 32)}`;
}

export function hashInputs(value: unknown): string {
  return `sha256:${createHash("sha256").update(stableStringify(value)).digest("hex").slice(0, 32)}`;
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function encodeRecord(record: AuditRecord): string {
  const json = JSON.stringify(record);
  const bytes = Buffer.byteLength(json, "utf8");
  if (bytes > MAX_RECORD_BYTES) throw new Error(`HCS record is ${bytes} bytes, limit ${MAX_RECORD_BYTES}`);
  return json;
}

export interface SubmittedRecord {
  sequence: number;
  txId: string;
  topicId: string;
}

export class HcsWriter {
  private readonly clients = new Map<AgentName, Client>();

  constructor(
    readonly network: Network,
    readonly topicId: string,
    agents: AgentAccount[],
  ) {
    for (const agent of agents) {
      const client = network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
      client.setOperator(AccountId.fromString(agent.accountId), agent.key);
      this.clients.set(agent.name, client);
    }
  }

  /** Submitted and paid by the acting agent's own account (AC15.2). */
  async submit(agent: AgentName, record: AuditRecord): Promise<SubmittedRecord> {
    const client = this.clients.get(agent);
    if (!client) throw new Error(`No account configured for ${agent}`);
    const tx = await new TopicMessageSubmitTransaction()
      .setTopicId(TopicId.fromString(this.topicId))
      .setMessage(encodeRecord(record))
      .execute(client);
    const receipt = await tx.getReceipt(client);
    return { sequence: Number(receipt.topicSequenceNumber), txId: tx.transactionId.toString(), topicId: this.topicId };
  }

  close(): void {
    for (const client of this.clients.values()) client.close();
  }
}

export interface TopicMessage {
  sequence: number;
  consensusAt: string;
  payer: string;
  record: AuditRecord | null;
  raw: string;
}

interface MirrorTopicMessage {
  sequence_number: number;
  consensus_timestamp: string;
  payer_account_id: string;
  message: string;
}

export async function readTopic(mirror: MirrorClient, topicId: string, maxPages = 50): Promise<TopicMessage[]> {
  const messages = await mirror.all<"messages", MirrorTopicMessage>(`/api/v1/topics/${topicId}/messages?limit=100&order=asc`, "messages", maxPages);
  return messages.map((m) => {
    const raw = Buffer.from(m.message, "base64").toString("utf8");
    let record: AuditRecord | null = null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && (parsed as { v?: unknown }).v === 1 && typeof (parsed as { t?: unknown }).t === "string") {
        record = parsed as AuditRecord;
      }
    } catch {
      record = null;
    }
    return { sequence: m.sequence_number, consensusAt: m.consensus_timestamp, payer: m.payer_account_id, record, raw };
  });
}
