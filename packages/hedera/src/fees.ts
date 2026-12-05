import type { FeeAction } from "@rell/core";
import type { MirrorClient } from "./mirror.ts";

/** Mirror transaction types whose median fee replaces the PRD 4.3 table (PRD 18.5). */
const SAMPLED: Partial<Record<FeeAction, string>> = {
  claim: "TOKENCLAIMAIRDROP",
  approve: "CRYPTOAPPROVEALLOWANCE",
  revoke: "CRYPTOAPPROVEALLOWANCE",
  associate: "TOKENASSOCIATE",
  stakingUpdate: "CRYPTOUPDATEACCOUNT",
  hcs: "CONSENSUSSUBMITMESSAGE",
};

const CACHE_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: Partial<Record<FeeAction, bigint>> }>();

function median(values: bigint[]): bigint | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

/** Median charged fee of the latest 100 successful transactions of each sampled type, refreshed hourly. */
export async function sampleFeeMedians(mirror: MirrorClient): Promise<Partial<Record<FeeAction, bigint>>> {
  const hit = cache.get(mirror.network);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const out: Partial<Record<FeeAction, bigint>> = {};
  const byType = new Map<string, bigint | null>();
  for (const [action, type] of Object.entries(SAMPLED) as [FeeAction, string][]) {
    if (!byType.has(type)) {
      try {
        const body = await mirror.get<{ transactions: { charged_tx_fee: number }[] }>(
          `/api/v1/transactions?transactiontype=${type}&result=success&limit=100&order=desc`,
        );
        byType.set(type, median(body.transactions.map((t) => BigInt(t.charged_tx_fee)).filter((fee) => fee > 0n)));
      } catch {
        byType.set(type, null);
      }
    }
    const value = byType.get(type);
    if (value != null) out[action] = value;
  }
  cache.set(mirror.network, { at: Date.now(), value: out });
  return out;
}
