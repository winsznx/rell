import { DEPOSIT_STEPS_PCT, makeCandidate } from "./candidates.ts";
import type { FeeEstimates } from "./fees.ts";
import { remainingToday, type SpendEntry } from "./limits.ts";
import { evaluateNativeStake, type NativeStakeEvaluation, type StakingNode } from "./staking.ts";
import type { Candidate, Network, OwnerLimits, Refusal, Verdict } from "./types.ts";
import { BPS_DENOMINATOR, ceilDiv, hbar, maxOf, minOf, TINYBAR_PER_HBAR, toBigInt } from "./units.ts";

export const RESERVE_MIN_TINYBAR = hbar(20n);
export const MIN_DEPOSIT_FLOOR_TINYBAR = hbar(300n);
export const BREAKEVEN_MAX_DAYS = 90n;
/** Deposits need HBARX to beat native staking by more than one point (12.5). */
export const MIN_RATE_EDGE_BPS = 100n;
/** Market route allowed only if HBAR paid per HBARX is at most 0.5% above redemption. */
export const MAX_MARKET_PREMIUM_BPS = 50n;
export const ROUTE_TIE_HBARX_UNITS = 5_000_000n;
export const HBARX_POOL_FLOOR_TINYBAR = hbar(10_000n);
/** `getExchangeRate()` and HBARX both use 8 decimals. */
export const RATE_SCALE = 100_000_000n;

const DAYS_PER_YEAR = 365n;

/** reserve = max(owner floor, 1.5 x largest single outgoing HBAR in 30 days, 20 HBAR). */
export function computeReserve(ownerFloorTinybar: bigint, largestOutflow30dTinybar: bigint): bigint {
  return maxOf(ownerFloorTinybar, (largestOutflow30dTinybar * 3n) / 2n, RESERVE_MIN_TINYBAR);
}

export function computeIdle(balanceTinybar: bigint, reserveTinybar: bigint, committedTinybar: bigint): bigint {
  const idle = balanceTinybar - reserveTinybar - committedTinybar;
  return idle > 0n ? idle : 0n;
}

/** Annualized growth of the redemption rate over `days`, basis points, rounded down. */
export function annualizedGrowthBps(rateNow: bigint, ratePast: bigint, days: number): bigint {
  if (ratePast <= 0n || !Number.isInteger(days) || days <= 0) throw new RangeError("Growth needs a positive past rate and whole days");
  return ((rateNow - ratePast) * BPS_DENOMINATOR * DAYS_PER_YEAR) / (ratePast * BigInt(days));
}

export type DepositRoute = "market" | "mint";

/** Entry fee for the route, association if needed, and the unstaking exit (approve plus `unStake`). */
export function roundTripFee(route: DepositRoute, fees: FeeEstimates, needsAssociation: boolean): bigint {
  const entry = route === "market" ? fees.swapHbarToToken : fees.stake;
  return entry + (needsAssociation ? fees.associate : 0n) + fees.approve + fees.unStake;
}

/** Days for the HBARX edge over native staking to repay the round trip. Null when there is no edge. */
export function breakevenDays(amountTinybar: bigint, roundTripTinybar: bigint, rLstBps: bigint, rNativeBps: bigint): number | null {
  const edge = rLstBps - rNativeBps;
  if (edge <= 0n || amountTinybar <= 0n) return null;
  const hundredths = (roundTripTinybar * DAYS_PER_YEAR * BPS_DENOMINATOR * 100n) / (amountTinybar * edge);
  return Number(hundredths) / 100;
}

/** max(300 HBAR, smallest whole HBAR amount with breakeven at most 90 days). Null when there is no edge. */
export function minDeposit(roundTripTinybar: bigint, rLstBps: bigint, rNativeBps: bigint): bigint | null {
  const edge = rLstBps - rNativeBps;
  if (edge <= 0n) return null;
  const smallest = ceilDiv(roundTripTinybar * DAYS_PER_YEAR * BPS_DENOMINATOR, BREAKEVEN_MAX_DAYS * edge);
  return maxOf(MIN_DEPOSIT_FLOOR_TINYBAR, ceilDiv(smallest, TINYBAR_PER_HBAR) * TINYBAR_PER_HBAR);
}

export function maxDeposit(idleTinybar: bigint, limits: OwnerLimits, ledger: readonly SpendEntry[], now: number): bigint {
  return minOf(idleTinybar, toBigInt(limits.perActionTinybar, "perActionTinybar"), remainingToday(ledger, now, limits));
}

/** 25, 50, 75 and 100% of the maximum, rounded down to whole HBAR, dropping any below the minimum. */
export function depositAmounts(maxDepositTinybar: bigint, minDepositTinybar: bigint): { pct: number; tinybar: bigint }[] {
  return DEPOSIT_STEPS_PCT.map((pct) => ({
    pct,
    tinybar: ((maxDepositTinybar * BigInt(pct)) / 100n / TINYBAR_PER_HBAR) * TINYBAR_PER_HBAR,
  })).filter(({ tinybar }) => tinybar > 0n && tinybar >= minDepositTinybar);
}

/** Refuse deposits when the redemption rate fell against 24 hours earlier. */
export function rateIsSane(rateNow: bigint, rate24hAgo: bigint): boolean {
  return rateNow >= rate24hAgo;
}

export interface RouteInput {
  amountTinybar: bigint;
  /** HBAR per HBARX, 8 decimals. */
  rate: bigint;
  fees: FeeEstimates;
  /** Router quote of HBARX units for `amountTinybar`, or null when there is no quote. */
  marketQuoteHbarx: bigint | null;
  poolHbarTinybar: bigint | null;
  mintPaused: boolean;
  mintSimulationOk: boolean;
}

export interface RouteChoice {
  route: DepositRoute | null;
  netMarketHbarx: bigint | null;
  netMintHbarx: bigint;
  marketAllowed: boolean;
  mintAllowed: boolean;
  refusal: Refusal | null;
}

function hbarxFor(tinybar: bigint, rate: bigint): bigint {
  return (tinybar * RATE_SCALE) / rate;
}

/**
 * 12.5 route: netMarket = quote - swapFee/rate, netMint = amount/rate - mintFee/rate. The larger wins;
 * within 0.05 HBARX the market route wins. Guards from AC5.3.
 */
export function chooseRoute(input: RouteInput): RouteChoice {
  const { amountTinybar, rate, fees, marketQuoteHbarx } = input;
  if (rate <= 0n) throw new RangeError("Exchange rate must be positive");
  const premiumOk =
    marketQuoteHbarx !== null &&
    marketQuoteHbarx > 0n &&
    amountTinybar * RATE_SCALE * BPS_DENOMINATOR <= rate * (BPS_DENOMINATOR + MAX_MARKET_PREMIUM_BPS) * marketQuoteHbarx;
  const poolOk = input.poolHbarTinybar !== null && input.poolHbarTinybar >= HBARX_POOL_FLOOR_TINYBAR;
  const marketAllowed = premiumOk && poolOk;
  const mintAllowed = !input.mintPaused && input.mintSimulationOk;

  const netMarketHbarx = marketQuoteHbarx === null ? null : marketQuoteHbarx - hbarxFor(fees.swapHbarToToken, rate);
  const netMintHbarx = hbarxFor(amountTinybar, rate) - hbarxFor(fees.stake, rate);

  let route: DepositRoute | null = null;
  if (marketAllowed && mintAllowed && netMarketHbarx !== null) {
    route = netMarketHbarx + ROUTE_TIE_HBARX_UNITS >= netMintHbarx ? "market" : "mint";
  } else if (marketAllowed) {
    route = "market";
  } else if (mintAllowed) {
    route = "mint";
  }

  const refusal: Refusal | null =
    route === null && input.mintPaused ? { code: "paused", params: { protocol: "Stader" } } : null;
  return { route, netMarketHbarx, netMintHbarx, marketAllowed, mintAllowed, refusal };
}

/** Mainnet HBARX readings. Informational in this build: no deposit is offered (2.0). */
export interface HbarxRates {
  rateNow: string;
  rate24hAgo: string;
  rate30dAgo: string;
  nativeRateBps: number;
  needsAssociation: boolean;
  mintPaused: boolean;
  mintSimulationOk: boolean;
  /** Router quote for depositing the comparison amount on the market route. */
  market: { amountTinybar: string; hbarxOut: string; poolHbarTinybar: string } | null;
}

export interface HbarxComparison {
  network: "mainnet";
  rLstBps: string;
  rNativeBps: string;
  rateSane: boolean;
  minDepositTinybar: string | null;
  maxDepositTinybar: string;
  amounts: { pct: number; tinybar: string }[];
  /** Deposits would be offered under 12.5 if this build executed them. */
  wouldOffer: boolean;
  breakevenDaysAtMin: number | null;
  route: {
    amountTinybar: string;
    choice: DepositRoute | null;
    netMarketHbarx: string | null;
    netMintHbarx: string;
    refusal: Refusal | null;
  } | null;
}

export interface IdleInput {
  network: Network;
  /** Single-key account that has proved ownership. Only testnet accounts execute (2.0). */
  executable: boolean;
  balanceTinybar: string;
  largestOutflow30dTinybar: string;
  /** HBAR already committed to open proposals. */
  committedTinybar: string;
  limits: OwnerLimits;
  spendLedger: readonly SpendEntry[];
  now: number;
  fees: FeeEstimates;
  stakedNodeId: number | null;
  nodes: readonly StakingNode[];
  hbarx: HbarxRates | null;
}

export interface IdleEvaluation {
  verdict: Verdict;
  refusal: Refusal | null;
  candidates: Candidate[];
  reserveTinybar: string;
  idleTinybar: string;
  /** 9.10: spare HBAR too small to earn back the fee; native staking is still free. */
  belowMinimum: boolean;
  staking: NativeStakeEvaluation;
  comparison: HbarxComparison | null;
}

function compare(input: IdleInput, hbarx: HbarxRates, idle: bigint): HbarxComparison {
  const rateNow = toBigInt(hbarx.rateNow, "rateNow");
  const rLst = annualizedGrowthBps(rateNow, toBigInt(hbarx.rate30dAgo, "rate30dAgo"), 30);
  const rNative = BigInt(hbarx.nativeRateBps);
  const rateSane = rateIsSane(rateNow, toBigInt(hbarx.rate24hAgo, "rate24hAgo"));
  const cheapestRoundTrip = minOf(
    roundTripFee("market", input.fees, hbarx.needsAssociation),
    roundTripFee("mint", input.fees, hbarx.needsAssociation),
  );
  const min = minDeposit(cheapestRoundTrip, rLst, rNative);
  const max = maxDeposit(idle, input.limits, input.spendLedger, input.now);
  const amounts = min === null ? [] : depositAmounts(max, min);
  const wouldOffer = min !== null && max >= min && rLst > rNative + MIN_RATE_EDGE_BPS && rateSane && amounts.length > 0;

  let route: HbarxComparison["route"] = null;
  if (hbarx.market) {
    const amount = toBigInt(hbarx.market.amountTinybar, "market amountTinybar");
    const choice = chooseRoute({
      amountTinybar: amount,
      rate: rateNow,
      fees: input.fees,
      marketQuoteHbarx: toBigInt(hbarx.market.hbarxOut, "market hbarxOut"),
      poolHbarTinybar: toBigInt(hbarx.market.poolHbarTinybar, "market poolHbarTinybar"),
      mintPaused: hbarx.mintPaused,
      mintSimulationOk: hbarx.mintSimulationOk,
    });
    route = {
      amountTinybar: amount.toString(),
      choice: choice.route,
      netMarketHbarx: choice.netMarketHbarx?.toString() ?? null,
      netMintHbarx: choice.netMintHbarx.toString(),
      refusal: choice.refusal,
    };
  }

  return {
    network: "mainnet",
    rLstBps: rLst.toString(),
    rNativeBps: rNative.toString(),
    rateSane,
    minDepositTinybar: min?.toString() ?? null,
    maxDepositTinybar: max.toString(),
    amounts: amounts.map(({ pct, tinybar }) => ({ pct, tinybar: tinybar.toString() })),
    wouldOffer,
    breakevenDaysAtMin: min === null ? null : breakevenDays(min, cheapestRoundTrip, rLst, rNative),
    route,
  };
}

/**
 * 12.5 under the 2.0 override: no deposit is executed. Candidates are `no_change`, plus
 * `native_stake` for an executable testnet account when AC7.1 applies. The HBARX numbers are
 * an informational mainnet reading when rates are supplied.
 */
export function evaluateIdle(input: IdleInput): IdleEvaluation {
  const balance = toBigInt(input.balanceTinybar, "balanceTinybar");
  const reserve = computeReserve(
    toBigInt(input.limits.reserveFloorTinybar, "reserveFloorTinybar"),
    toBigInt(input.largestOutflow30dTinybar, "largestOutflow30dTinybar"),
  );
  const idle = computeIdle(balance, reserve, toBigInt(input.committedTinybar, "committedTinybar"));
  const comparison = input.hbarx ? compare(input, input.hbarx, idle) : null;
  const minimum = comparison?.minDepositTinybar ? BigInt(comparison.minDepositTinybar) : MIN_DEPOSIT_FLOOR_TINYBAR;

  const staking = evaluateNativeStake({
    stakedNodeId: input.stakedNodeId,
    nodes: input.nodes,
    executable: input.executable && input.network === "testnet",
    fees: input.fees,
  });
  const stake = staking.candidates.find((c) => c.code === "native_stake");
  const candidates = [makeCandidate("idle_hbar", "no_change", 0n)];
  if (stake) candidates.push(makeCandidate("idle_hbar", "native_stake", BigInt(stake.feeTinybar), stake.params));

  return {
    verdict: stake ? "do" : "leave",
    refusal: null,
    candidates,
    reserveTinybar: reserve.toString(),
    idleTinybar: idle.toString(),
    belowMinimum: idle < minimum,
    staking,
    comparison,
  };
}
