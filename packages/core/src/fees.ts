import { toBigInt } from "./units.ts";

export type FeeAction =
  | "claim"
  | "approve"
  | "revoke"
  | "swapTokenToHbar"
  | "swapHbarToToken"
  | "stake"
  | "unStake"
  | "associate"
  | "stakingUpdate"
  | "hcs";

/** Estimated network fee per action, in tinybar. */
export type FeeEstimates = Readonly<Record<FeeAction, bigint>>;

/** Section 4.3, measured on mainnet 5 December. The first value until live medians replace it (18.5). */
export const DEFAULT_FEES: FeeEstimates = {
  claim: 1_900_000n,
  approve: 118_000_000n,
  revoke: 118_000_000n,
  swapTokenToHbar: 186_000_000n,
  swapHbarToToken: 41_000_000n,
  stake: 140_000_000n,
  unStake: 28_000_000n,
  associate: 107_000_000n,
  stakingUpdate: 470_000n,
  hcs: 650_000n,
};

export function feeEstimates(liveMedians: Partial<Record<FeeAction, bigint | string>> = {}): FeeEstimates {
  const fees: Record<FeeAction, bigint> = { ...DEFAULT_FEES };
  for (const [action, value] of Object.entries(liveMedians) as [FeeAction, bigint | string | undefined][]) {
    if (value === undefined) continue;
    const parsed = toBigInt(value, `fee ${action}`);
    if (parsed < 0n) throw new RangeError(`fee ${action} cannot be negative`);
    fees[action] = parsed;
  }
  return fees;
}

/** Claim, exact approval and sale: the three steps of `claim_swap` (F4). */
export function claimSwapFees(fees: FeeEstimates): bigint {
  return fees.claim + fees.approve + fees.swapTokenToHbar;
}
