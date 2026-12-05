import { describe, expect, it } from "vitest";
import { DEFAULT_FEES } from "../src/fees.ts";
import {
  annualizedGrowthBps,
  breakevenDays,
  chooseRoute,
  computeIdle,
  computeReserve,
  depositAmounts,
  evaluateIdle,
  maxDeposit,
  minDeposit,
  rateIsSane,
  roundTripFee,
  type HbarxRates,
  type IdleInput,
} from "../src/idle.ts";
import { renderRefusal } from "../src/refusals.ts";
import type { StakingNode } from "../src/staking.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";
import { HBAR, NOW } from "./fixtures.ts";

const RATE = 144_890_000n;
const NODES: StakingNode[] = [{ nodeId: 3, declineReward: false, stakeTinybar: "100", maxStakeTinybar: "1000" }];

const HBARX: HbarxRates = {
  rateNow: "144890000",
  rate24hAgo: "144880000",
  rate30dAgo: "144190000",
  nativeRateBps: 181,
  needsAssociation: true,
  mintPaused: false,
  mintSimulationOk: true,
  market: { amountTinybar: (1_000n * HBAR).toString(), hbarxOut: "69037000000", poolHbarTinybar: (24_000_000n * HBAR).toString() },
};

/** Worked example E (12.8). */
function exampleE(overrides: Partial<IdleInput> = {}): IdleInput {
  return {
    network: "testnet",
    executable: true,
    balanceTinybar: (1_500n * HBAR).toString(),
    largestOutflow30dTinybar: (120n * HBAR).toString(),
    committedTinybar: "0",
    limits: DEFAULT_LIMITS,
    spendLedger: [],
    now: NOW,
    fees: DEFAULT_FEES,
    stakedNodeId: null,
    nodes: NODES,
    hbarx: null,
    ...overrides,
  };
}

describe("idle maths (12.5), example E", () => {
  it("reserve = max(floor, 1.5 x largest outflow, 20)", () => {
    expect(computeReserve(100n * HBAR, 120n * HBAR)).toBe(180n * HBAR);
    expect(computeReserve(0n, 0n)).toBe(20n * HBAR);
    expect(computeReserve(100n * HBAR, 10n * HBAR)).toBe(100n * HBAR);
  });

  it("idle = balance - reserve - committed, never negative", () => {
    expect(computeIdle(1_500n * HBAR, 180n * HBAR, 0n)).toBe(1_320n * HBAR);
    expect(computeIdle(1_500n * HBAR, 180n * HBAR, 20n * HBAR)).toBe(1_300n * HBAR);
    expect(computeIdle(100n * HBAR, 180n * HBAR, 0n)).toBe(0n);
  });

  it("maxDeposit = min(idle, per action, remaining today)", () => {
    expect(maxDeposit(1_320n * HBAR, DEFAULT_LIMITS, [], NOW)).toBe(1_000n * HBAR);
    expect(maxDeposit(1_320n * HBAR, DEFAULT_LIMITS, [{ at: NOW - 1, tinybar: 1_700n * HBAR }], NOW)).toBe(300n * HBAR);
  });

  it("breakeven at 300 HBAR with a 3.0 HBAR round trip is about 88 days, so minDeposit is 300", () => {
    expect(breakevenDays(300n * HBAR, 3n * HBAR, 594n, 181n)).toBe(88.37);
    expect(minDeposit(3n * HBAR, 594n, 181n)).toBe(300n * HBAR);
    expect(breakevenDays(300n * HBAR, 3n * HBAR, 181n, 181n)).toBeNull();
    expect(minDeposit(3n * HBAR, 100n, 181n)).toBeNull();
  });

  it("raises minDeposit above 300 when the edge is thin", () => {
    expect(minDeposit(3n * HBAR, 281n, 181n)).toBe(1_217n * HBAR);
  });

  it("candidates are 25/50/75/100% of maxDeposit in whole HBAR, dropping those under the minimum", () => {
    expect(depositAmounts(1_000n * HBAR, 300n * HBAR)).toEqual([
      { pct: 50, tinybar: 500n * HBAR },
      { pct: 75, tinybar: 750n * HBAR },
      { pct: 100, tinybar: 1_000n * HBAR },
    ]);
    expect(depositAmounts(1_001n * HBAR + 99n, 0n).map((a) => a.tinybar)).toEqual([250n * HBAR, 500n * HBAR, 750n * HBAR, 1_001n * HBAR]);
  });

  it("round trip includes entry, association and the unstaking exit", () => {
    expect(roundTripFee("market", DEFAULT_FEES, true)).toBe(294_000_000n);
    expect(roundTripFee("mint", DEFAULT_FEES, false)).toBe(286_000_000n);
  });

  it("annualizes 30 day growth of the redemption rate", () => {
    expect(annualizedGrowthBps(RATE, 144_190_000n, 30)).toBe(590n);
    expect(() => annualizedGrowthBps(RATE, 0n, 30)).toThrow(RangeError);
  });

  it("refuses deposits when the rate fell over 24 hours", () => {
    expect(rateIsSane(RATE, RATE - 1n)).toBe(true);
    expect(rateIsSane(RATE - 1n, RATE)).toBe(false);
  });
});

describe("chooseRoute", () => {
  const base = {
    amountTinybar: 1_000n * HBAR,
    rate: RATE,
    fees: DEFAULT_FEES,
    marketQuoteHbarx: 69_037_000_000n,
    poolHbarTinybar: 24_000_000n * HBAR,
    mintPaused: false,
    mintSimulationOk: true,
  };

  it("E: market wins by about 0.88 HBARX for 1,000 HBAR", () => {
    const choice = chooseRoute(base);
    expect(choice.route).toBe("market");
    expect(choice.netMarketHbarx).toBe(69_008_702_671n);
    expect(choice.netMintHbarx).toBe(68_921_250_604n);
  });

  it("takes the market route on a tie within 0.05 HBARX, and mint beyond it", () => {
    const mintNet = chooseRoute(base).netMintHbarx;
    const swapFeeHbarx = (DEFAULT_FEES.swapHbarToToken * 100_000_000n) / RATE;
    const tieQuote = mintNet - 4_000_000n + swapFeeHbarx;
    expect(chooseRoute({ ...base, marketQuoteHbarx: tieQuote }).route).toBe("market");
    expect(chooseRoute({ ...base, marketQuoteHbarx: tieQuote - 2_000_000n }).route).toBe("mint");
  });

  it("disables the market route over a 0.5% premium or a thin pool, and mint when paused", () => {
    expect(chooseRoute({ ...base, marketQuoteHbarx: 68_000_000_000n }).marketAllowed).toBe(false);
    expect(chooseRoute({ ...base, poolHbarTinybar: 9_999n * HBAR }).marketAllowed).toBe(false);
    const paused = chooseRoute({ ...base, mintPaused: true, poolHbarTinybar: null });
    expect(paused.route).toBeNull();
    expect(renderRefusal(paused.refusal!)).toBe("Stader has paused this action.");
    expect(chooseRoute({ ...base, mintPaused: true }).route).toBe("market");
  });
});

describe("evaluateIdle (2.0 override: no deposits)", () => {
  it("E on testnet: offers no_change and native_stake, never a deposit", () => {
    const result = evaluateIdle(exampleE());
    expect(result.reserveTinybar).toBe((180n * HBAR).toString());
    expect(result.idleTinybar).toBe((1_320n * HBAR).toString());
    expect(result.verdict).toBe("do");
    expect(result.candidates.map((c) => [c.code, c.safetyRank])).toEqual([
      ["no_change", 0],
      ["native_stake", 2],
    ]);
    expect(result.candidates.some((c) => c.code === "deposit")).toBe(false);
    expect(result.belowMinimum).toBe(false);
    expect(result.comparison).toBeNull();
  });

  it("reports the HBARX comparison as an informational mainnet reading", () => {
    const comparison = evaluateIdle(exampleE({ hbarx: HBARX })).comparison;
    expect(comparison).toMatchObject({
      network: "mainnet",
      rLstBps: "590",
      rNativeBps: "181",
      rateSane: true,
      minDepositTinybar: (300n * HBAR).toString(),
      maxDepositTinybar: (1_000n * HBAR).toString(),
      wouldOffer: true,
    });
    expect(comparison?.amounts.map((a) => a.pct)).toEqual([50, 75, 100]);
    expect(comparison?.route?.choice).toBe("market");
  });

  it("would not offer deposits when the rate fell", () => {
    expect(evaluateIdle(exampleE({ hbarx: { ...HBARX, rate24hAgo: "144900000" } })).comparison?.wouldOffer).toBe(false);
  });

  it("never offers anything that signs on mainnet", () => {
    const result = evaluateIdle(exampleE({ network: "mainnet" }));
    expect(result.candidates.map((c) => c.code)).toEqual(["no_change"]);
    expect(result.verdict).toBe("leave");
    expect(result.staking.proposedNodeId).toBe(3);
  });

  it("marks spare HBAR below the deposit minimum (9.10)", () => {
    const result = evaluateIdle(exampleE({ balanceTinybar: (350n * HBAR).toString(), largestOutflow30dTinybar: "0" }));
    expect(result.idleTinybar).toBe((250n * HBAR).toString());
    expect(result.belowMinimum).toBe(true);
  });

  it("has nothing idle when the reserve exceeds the balance", () => {
    expect(evaluateIdle(exampleE({ balanceTinybar: (50n * HBAR).toString() })).idleTinybar).toBe("0");
  });

  it("offers only no_change when already staking to a rewarding node", () => {
    expect(evaluateIdle(exampleE({ stakedNodeId: 3 })).candidates.map((c) => c.code)).toEqual(["no_change"]);
  });
});
