import { makeCandidate } from "./candidates.ts";
import type { FeeEstimates } from "./fees.ts";
import type { AllowanceData, Candidate, Network, Verdict } from "./types.ts";
import { minOf, toBigInt } from "./units.ts";

export type SpenderName = Exclude<AllowanceData["spender"]["name"], "unknown">;

export interface SpenderEntry {
  name: SpenderName;
  label: string;
}

/** Known spenders keyed by account ID. Passed in as data so the server can load its own registry. */
export type SpenderRegistry = Readonly<Record<string, SpenderEntry>>;

/** Section 18.1. */
export const MAINNET_SPENDERS: SpenderRegistry = {
  "0.0.3045981": { name: "saucerswap_router", label: "SaucerSwap router" },
  "0.0.3949434": { name: "known", label: "SaucerSwap V2 router" },
  "0.0.6755814": { name: "known", label: "SaucerSwap router with fee" },
  "0.0.4053945": { name: "known", label: "SaucerSwap V2 position manager" },
  "0.0.1077627": { name: "known", label: "SaucerSwap Masterchef" },
  "0.0.1460199": { name: "known", label: "SaucerSwap Mothership" },
  "0.0.1412503": { name: "stader", label: "Stader" },
  "0.0.1461860": { name: "deprecated_router", label: "Old SaucerSwap router" },
  "0.0.1062787": { name: "deprecated_router", label: "Old SaucerSwap router" },
  "0.0.1456985": { name: "whbar_contract", label: "WHBAR contract" },
};

/** Section 18.4. */
export const TESTNET_SPENDERS: SpenderRegistry = {
  "0.0.19264": { name: "saucerswap_router", label: "SaucerSwap router" },
};

export const SPENDERS_BY_NETWORK: Readonly<Record<Network, SpenderRegistry>> = {
  mainnet: MAINNET_SPENDERS,
  testnet: TESTNET_SPENDERS,
};

export const RECENT_USE_DAYS = 30;
export const REVOKE_WORTH_FEE_MULTIPLE = 2n;

export type AllowanceNote =
  /** Known spender, reachable value under twice the revoke fee. */
  | "not_worth_fee"
  /** The allowance itself is larger than that threshold, so it matters again if the owner receives the asset. */
  | "large_limit"
  /** Reachable value could not be priced. */
  | "value_unknown";

export interface AllowanceInput {
  allowanceType: AllowanceData["allowanceType"];
  spenderId: string;
  registry: SpenderRegistry;
  /** Remaining allowance in base units of the asset (tinybar for HBAR). Ignored for `nft_all`. */
  remaining: string;
  unlimited: boolean;
  /** Owner balance of the asset in base units; for `nft_all`, serials of that collection held. */
  ownerBalance: string;
  /** Tinybar per whole token, for valuing a token allowance. Null when there is no price. */
  tokenPrice: { tinybarPerToken: string; decimals: number } | null;
  lastUseDaysAgo: number | null;
  fees: FeeEstimates;
}

export interface AllowanceEvaluation {
  verdict: Verdict;
  spender: AllowanceData["spender"];
  reachableUnits: string;
  reachableTinybar: string | null;
  candidates: Candidate[];
  notes: AllowanceNote[];
}

function valueOf(units: bigint, input: AllowanceInput): bigint | null {
  if (units === 0n || input.allowanceType === "hbar") return units;
  if (input.allowanceType === "nft_all" || input.tokenPrice === null) return null;
  const price = toBigInt(input.tokenPrice.tinybarPerToken, "tinybarPerToken");
  return (units * price) / 10n ** BigInt(input.tokenPrice.decimals);
}

/** Section 12.6, row by row. */
export function evaluateAllowance(input: AllowanceInput): AllowanceEvaluation {
  const entry = input.registry[input.spenderId];
  const spender: AllowanceData["spender"] = entry
    ? { accountId: input.spenderId, name: entry.name, label: entry.label }
    : { accountId: input.spenderId, name: "unknown", label: `Unknown contract ${input.spenderId}` };

  const balance = toBigInt(input.ownerBalance, "ownerBalance");
  const remaining = toBigInt(input.remaining, "remaining");
  const reachableUnits =
    input.allowanceType === "nft_all" ? balance : input.unlimited ? balance : minOf(remaining, balance);
  const reachableTinybar = valueOf(reachableUnits, input);
  const revokeFee = input.fees.revoke;
  const revoke = makeCandidate("allowance", "revoke", revokeFee, { spender: input.spenderId });
  const keep = makeCandidate("allowance", "keep", 0n, { spender: input.spenderId });
  const notes: AllowanceNote[] = [];
  if (reachableUnits > 0n && reachableTinybar === null) notes.push("value_unknown");

  const result = (candidates: Candidate[]): AllowanceEvaluation => ({
    verdict: candidates.some((c) => c.code === "revoke") ? "do" : "leave",
    spender,
    reachableUnits: reachableUnits.toString(),
    reachableTinybar: reachableTinybar?.toString() ?? null,
    candidates,
    notes,
  });

  if (spender.name === "whbar_contract" || spender.name === "deprecated_router") return result([revoke]);
  if (spender.name === "unknown") return result(reachableUnits > 0n ? [revoke] : [revoke, keep]);

  const threshold = REVOKE_WORTH_FEE_MULTIPLE * revokeFee;
  if (reachableTinybar !== null && reachableTinybar < threshold) {
    notes.push("not_worth_fee");
    const limitValue = input.unlimited ? null : valueOf(remaining, input);
    if (input.unlimited || (limitValue !== null && limitValue >= threshold)) notes.push("large_limit");
    return result([keep]);
  }
  const usedRecently = input.lastUseDaysAgo !== null && input.lastUseDaysAgo <= RECENT_USE_DAYS;
  return result(usedRecently ? [keep, revoke] : [revoke, keep]);
}
