import { DEFAULT_LIMITS, type Network } from "@rell/core";
import { type AuditRecord, type TopicMessage, readTopic } from "./hcs.ts";
import type { MirrorClient } from "./mirror.ts";

export interface AuditFailure {
  sequence: number;
  problem: string;
}

export interface AuditReport {
  topicId: string;
  network: Network;
  checked: number;
  executed: number;
  failures: AuditFailure[];
  notes: string[];
  passed: boolean;
}

const PROPOSAL_FREE = new Set(["identity", "limits", "paid_data", "feasibility"]);

function nativeAccount(uaid: string): string | null {
  const match = uaid.match(/nativeId=hedera:[a-z]+:(0\.0\.\d+)/);
  return match?.[1] ?? null;
}

/**
 * Checks the audit topic with no keys, using only the mirror node (AC12.4):
 * every record is paid by the agent it names; every result has an earlier proposal; where a model
 * chose, a Checker record exists and did not veto; each named transaction exists, carries the memo
 * `rell:{decisionId}`, has the recorded result and a consistent payer; no proposed minimum exceeds
 * the per-action limit recorded for that account.
 */
export async function verifyAudit(mirror: MirrorClient, topicId: string): Promise<AuditReport> {
  const messages: TopicMessage[] = await readTopic(mirror, topicId);
  const failures: AuditFailure[] = [];
  const notes: string[] = [];
  const byDecision = new Map<string, { seq: number; record: AuditRecord }[]>();
  const limitsByAcct = new Map<string, bigint>();
  const payerByDecision = new Map<string, string>();
  let executed = 0;

  for (const message of messages) {
    const record = message.record;
    if (!record) {
      failures.push({ sequence: message.sequence, problem: "not a Rell v1 record" });
      continue;
    }
    const agentAccount = nativeAccount(record.agent);
    if (agentAccount && agentAccount !== message.payer) {
      failures.push({ sequence: message.sequence, problem: `paid by ${message.payer}, but names agent account ${agentAccount}` });
    }
    if (record.t === "limits" && record.acct && record.extra?.perActionTinybar) {
      limitsByAcct.set(record.acct, BigInt(record.extra.perActionTinybar));
    }
    if (PROPOSAL_FREE.has(record.t) || !record.d) continue;

    const history = byDecision.get(record.d) ?? [];
    const earlier = history.map((h) => h.record);
    const proposals = earlier.filter((r) => r.t === "proposed");

    if (record.t === "approved" && earlier.some((r) => r.t === "approved")) {
      notes.push(`sequence ${message.sequence}: repeated approval record for ${record.d} (harmless)`);
    }

    if (["approved", "submitted", "executed", "failed", "expired"].includes(record.t)) {
      if (proposals.length === 0) failures.push({ sequence: message.sequence, problem: `${record.t} for ${record.d} has no earlier proposal` });
      const lastScout = [...proposals].reverse().find((r) => !r.extra?.verdict);
      const modelChose = lastScout && lastScout.model && lastScout.model !== "code" && lastScout.model !== "owner" && lastScout.owner !== true;
      if (modelChose) {
        const checker = earlier.find((r) => r.extra?.verdict !== undefined || r.t === "vetoed");
        if (!checker) failures.push({ sequence: message.sequence, problem: `model choice for ${record.d} has no Checker record` });
        else if (checker.t === "vetoed") failures.push({ sequence: message.sequence, problem: `${record.t} for ${record.d} after a Checker veto` });
      }
      const limit = (record.acct ? limitsByAcct.get(record.acct) : undefined) ?? BigInt(DEFAULT_LIMITS.perActionTinybar);
      const min = lastScout?.min ?? null;
      if (record.t === "executed" && min && /^\d+$/.test(min) && BigInt(min) > limit) {
        failures.push({ sequence: message.sequence, problem: `minimum ${min} tinybar is over the per-action limit ${limit}` });
      }
    }

    if ((record.t === "executed" || record.t === "failed") && record.tx) {
      executed += record.t === "executed" ? 1 : 0;
      const tx = await mirror.transaction(record.tx);
      if (!tx) {
        failures.push({ sequence: message.sequence, problem: `transaction ${record.tx} not found on the mirror node` });
      } else {
        const memo = Buffer.from(tx.memo_base64, "base64").toString("utf8");
        if (memo !== `rell:${record.d}`) failures.push({ sequence: message.sequence, problem: `transaction memo "${memo}" is not rell:${record.d}` });
        const succeeded = tx.result === "SUCCESS";
        if (succeeded !== (record.t === "executed")) failures.push({ sequence: message.sequence, problem: `recorded ${record.t} but the ledger says ${tx.result}` });
        const payer = tx.transaction_id.split("-")[0] ?? "";
        const known = payerByDecision.get(record.d);
        if (known && known !== payer) failures.push({ sequence: message.sequence, problem: `paid by ${payer}, earlier steps of ${record.d} by ${known}` });
        payerByDecision.set(record.d, payer);
      }
    }

    history.push({ seq: message.sequence, record });
    byDecision.set(record.d, history);
  }

  return { topicId, network: mirror.network, checked: messages.length, executed, failures, notes, passed: failures.length === 0 };
}
