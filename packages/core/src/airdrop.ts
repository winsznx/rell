import { makeCandidate } from "./candidates.ts";
import { claimSwapFees, type FeeEstimates } from "./fees.ts";
import { detectImpersonation, impersonationRefusal, type ReviewedToken } from "./impersonation.ts";
import { checkLimits, type SpendEntry } from "./limits.ts";
import { detectLure, type LureReason } from "./lure.ts";
import type { AirdropData, Candidate, Network, OwnerLimits, PoolFacts, Refusal, TokenFacts, Verdict } from "./types.ts";
import { BPS_DENOMINATOR, ceilDiv, formatBps, formatHbar, hbar, maxOf, TINYBAR_PER_HBAR, toBigInt } from "./units.ts";

export const POOL_FLOOR_REVIEWED_TINYBAR = hbar(10_000n);
export const POOL_FLOOR_UNREVIEWED_TINYBAR = hbar(50_000n);
export const MIN_SWAP_VALUE_TINYBAR = hbar(20n);
export const SWAP_VALUE_FEE_MULTIPLE = 5n;
export const MAX_SECOND_PRICE_DIFF_BPS = 500;
/** `amountOutMin` is rounded down to this step so the minimum shown equals the minimum signed (AC4.2). */
export const MIN_OUT_STEP_TINYBAR = TINYBAR_PER_HBAR / 100n;

export type SwapRule = "pool_ok" | "impact_ok" | "value_ok" | "price_ok" | "limit_ok";

export type AirdropNote =
  /** Card says "not reviewed by SaucerSwap". */
  | "not_reviewed"
  /** Freeze, wipe, pause or KYC key present; shown on the card (13.4). */
  | "control_keys"
  /** `claim_keep` is offered; the card states that holding is price exposure. */
  | "price_exposure"
  /** A sender's balance is not checked yet, so no claim is offered (AC3.3). */
  | "sender_unchecked"
  /** Some senders no longer hold the tokens; their share is dropped from the claim. */
  | "sender_dropped";

export interface AirdropInput {
  network: Network;
  token: TokenFacts;
  isNft: boolean;
  senders: AirdropData["senders"];
  serialNumbers: readonly number[];
  /** Token appears in SaucerSwap's token list. */
  listed: boolean;
  /** SaucerSwap V1 pool against HBAR, or null. */
  pool: PoolFacts | null;
  /** Router quote for selling the claimable amount, tinybar. */
  quoteTinybar: string | null;
  /** Gap between SaucerSwap and the second price source, basis points. */
  secondPriceDiffBps: number | null;
  reviewedTokens: readonly ReviewedToken[];
  fees: FeeEstimates;
  limits: OwnerLimits;
  spendLedger: readonly SpendEntry[];
  now: number;
}

export interface AirdropEvaluation {
  verdict: Verdict;
  refusal: Refusal | null;
  /** Why the sale is not offered when keeping still is. */
  swapRefusal: Refusal | null;
  lure: LureReason | null;
  candidates: Candidate[];
  claimAmount: string;
  claimSenders: string[];
  amountOutMin: string | null;
  priceImpactBps: number | null;
  rulesPassed: SwapRule[];
  notes: AirdropNote[];
}

interface SwapCheck {
  rule: SwapRule;
  refusal: Refusal | null;
}

/** Price impact of selling `amountIn` into `reserveIn`, as an exact ratio check and a rounded-up figure. */
export function priceImpactBps(amountIn: bigint, reserveIn: bigint): bigint {
  const denominator = reserveIn + amountIn;
  if (denominator <= 0n) return BPS_DENOMINATOR;
  return ceilDiv(amountIn * BPS_DENOMINATOR, denominator);
}

export function amountOutMinFor(quoteTinybar: bigint, slippageBps: number): bigint {
  const raw = (quoteTinybar * (BPS_DENOMINATOR - BigInt(slippageBps))) / BPS_DENOMINATOR;
  return (raw / MIN_OUT_STEP_TINYBAR) * MIN_OUT_STEP_TINYBAR;
}

function hasControlKeys(token: TokenFacts): boolean {
  return token.keys.freeze || token.keys.wipe || token.keys.pause || token.keys.kyc;
}

function refused(refusal: Refusal, base: Pick<AirdropEvaluation, "lure" | "claimAmount" | "claimSenders" | "notes">): AirdropEvaluation {
  return {
    ...base,
    verdict: "refused",
    refusal,
    swapRefusal: null,
    candidates: [],
    amountOutMin: null,
    priceImpactBps: null,
    rulesPassed: [],
  };
}

function swapChecks(input: AirdropInput, amountIn: bigint, quote: bigint, pool: PoolFacts): SwapCheck[] {
  const { token, limits } = input;
  const reserveHbar = toBigInt(pool.reserveHbarTinybar, "reserveHbarTinybar");
  const reserveToken = toBigInt(pool.reserveToken, "reserveToken");
  const poolFloor = token.reviewed ? POOL_FLOOR_REVIEWED_TINYBAR : POOL_FLOOR_UNREVIEWED_TINYBAR;
  const fees = claimSwapFees(input.fees);
  const valueFloor = maxOf(MIN_SWAP_VALUE_TINYBAR, SWAP_VALUE_FEE_MULTIPLE * fees);
  const maxImpact = BigInt(limits.maxImpactBps);
  const impactWithin = amountIn * BPS_DENOMINATOR <= maxImpact * (reserveToken + amountIn);
  const diff = input.secondPriceDiffBps === null ? null : Math.abs(input.secondPriceDiffBps);

  return [
    {
      rule: "pool_ok",
      refusal:
        reserveHbar >= poolFloor
          ? null
          : { code: "thin_pool", params: { poolHbar: formatHbar(reserveHbar, "floor"), min: formatHbar(poolFloor, "exact") } },
    },
    {
      rule: "impact_ok",
      refusal: impactWithin
        ? null
        : {
            code: "price_impact",
            params: { impact: formatBps(priceImpactBps(amountIn, reserveToken)), max: formatBps(limits.maxImpactBps) },
          },
    },
    {
      rule: "value_ok",
      refusal:
        quote >= valueFloor
          ? null
          : { code: "fees_exceed_value", params: { fees: formatHbar(fees, "about"), value: formatHbar(quote, "about") } },
    },
    {
      rule: "price_ok",
      refusal:
        diff === null
          ? token.reviewed
            ? null
            : { code: "unknown_token", params: {} }
          : diff <= MAX_SECOND_PRICE_DIFF_BPS
            ? null
            : { code: "price_disagreement", params: { diff: formatBps(diff) } },
    },
    {
      rule: "limit_ok",
      refusal: checkLimits({ amountTinybar: quote, ledger: input.spendLedger, now: input.now, limits }),
    },
  ];
}

/**
 * Section 12.3 rules 1 to 7 in order (first failure wins), then the 12.4 sale thresholds,
 * 13.4 control flags and the `claim_keep` rule. NFTs stop after rule 4 and default to leave (AC3.2).
 */
export function evaluateAirdrop(input: AirdropInput): AirdropEvaluation {
  const { token, network, fees } = input;
  if (input.secondPriceDiffBps !== null && !Number.isInteger(input.secondPriceDiffBps)) {
    throw new TypeError("secondPriceDiffBps must be an integer");
  }

  const notes: AirdropNote[] = [];
  if (!token.reviewed) notes.push("not_reviewed");
  if (hasControlKeys(token)) notes.push("control_keys");

  const holding = input.senders.filter((sender) => sender.senderHolds !== false);
  if (holding.length < input.senders.length && holding.length > 0) notes.push("sender_dropped");
  const claimAmount = holding.reduce((sum, sender) => sum + toBigInt(sender.amount, "sender amount"), 0n);
  const claimSenders = holding.map((sender) => sender.accountId);

  const lure = detectLure({ name: token.name, symbol: token.symbol, memo: token.memo, reviewed: token.reviewed });
  const base = { lure, claimAmount: claimAmount.toString(), claimSenders, notes };

  if (lure) return refused({ code: "lure", params: {} }, base);
  const impersonation = detectImpersonation(token, input.reviewedTokens, network);
  if (impersonation) return refused(impersonationRefusal(impersonation, network), base);
  if (token.deleted || token.paused) return refused({ code: "unknown_token", params: {} }, base);
  if (holding.length === 0 || claimAmount <= 0n) return refused({ code: "sender_gone", params: {} }, base);

  const unchecked = holding.some((sender) => sender.senderHolds === null);
  if (unchecked) notes.push("sender_unchecked");
  const leave = makeCandidate("airdrop", "leave", 0n);
  const senderParam = claimSenders.join(",");

  if (input.isNft) {
    const claimable = !unchecked && (token.reviewed || !hasControlKeys(token));
    const candidates = claimable
      ? [leave, makeCandidate("airdrop", "claim_keep", fees.claim, { tokenId: token.tokenId, serials: input.serialNumbers.join(","), senders: senderParam })]
      : [leave];
    return { ...base, verdict: "leave", refusal: null, swapRefusal: null, candidates, amountOutMin: null, priceImpactBps: null, rulesPassed: [] };
  }

  const pool = input.pool;
  if (!input.listed || pool === null || input.quoteTinybar === null) return refused({ code: "unknown_token", params: {} }, base);
  if (token.hasCustomFees) return refused({ code: "custom_fee_token", params: {} }, base);
  const quote = toBigInt(input.quoteTinybar, "quoteTinybar");
  if (quote <= fees.claim) {
    return refused(
      { code: "fees_exceed_value", params: { fees: formatHbar(fees.claim, "about"), value: formatHbar(quote, "about") } },
      base,
    );
  }

  const checks = swapChecks(input, claimAmount, quote, pool);
  const rulesPassed = checks.filter((check) => check.refusal === null).map((check) => check.rule);
  const swapRefusal = checks.find((check) => check.refusal !== null)?.refusal ?? null;
  const impact = Number(priceImpactBps(claimAmount, toBigInt(pool.reserveToken, "reserveToken")));
  const swapAllowed = swapRefusal === null;
  const keepAllowed = token.reviewed;

  if (!swapAllowed && !keepAllowed) {
    return { ...refused(swapRefusal, base), priceImpactBps: impact, rulesPassed };
  }

  const amountOutMin = swapAllowed ? amountOutMinFor(quote, input.limits.slippageBps) : null;
  const candidates: Candidate[] = [leave];
  if (amountOutMin !== null) {
    candidates.push(
      makeCandidate("airdrop", "claim_swap", claimSwapFees(fees), {
        tokenId: token.tokenId,
        amountIn: claimAmount.toString(),
        quoteTinybar: quote.toString(),
        amountOutMin: amountOutMin.toString(),
        poolId: pool.poolId,
        senders: senderParam,
      }),
    );
  }
  if (keepAllowed) {
    notes.push("price_exposure");
    candidates.push(makeCandidate("airdrop", "claim_keep", fees.claim, { tokenId: token.tokenId, amount: claimAmount.toString(), senders: senderParam }));
  }

  return {
    ...base,
    verdict: unchecked ? "leave" : "do",
    refusal: null,
    swapRefusal,
    candidates: unchecked ? [leave] : candidates,
    amountOutMin: amountOutMin?.toString() ?? null,
    priceImpactBps: impact,
    rulesPassed,
  };
}
