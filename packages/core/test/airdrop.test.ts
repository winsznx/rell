import { describe, expect, it } from "vitest";
import { amountOutMinFor, evaluateAirdrop, priceImpactBps } from "../src/airdrop.ts";
import { checkSlippage } from "../src/policy.ts";
import { renderRefusal } from "../src/refusals.ts";
import { exampleA, HBAR, NOW, token } from "./fixtures.ts";

const deepPool = { poolId: "0.0.8000002", reserveHbarTinybar: (100_000n * HBAR).toString(), reserveToken: "1000000000000000" };

describe("evaluateAirdrop: worked examples (12.8)", () => {
  it("A: unreviewed token worth selling passes every threshold", () => {
    const result = evaluateAirdrop(exampleA());
    expect(result.verdict).toBe("do");
    expect(result.refusal).toBeNull();
    expect(result.rulesPassed).toEqual(["pool_ok", "impact_ok", "value_ok", "price_ok", "limit_ok"]);
    expect(result.priceImpactBps).toBe(79);
    expect(result.amountOutMin).toBe("39609000000");
    expect(result.notes).toContain("not_reviewed");
    expect(result.candidates.map((c) => [c.code, c.safetyRank])).toEqual([
      ["leave", 0],
      ["claim_swap", 1],
    ]);
    expect(result.candidates[1]?.feeTinybar).toBe("305900000");
    expect(result.candidates[1]?.params.amountOutMin).toBe("39609000000");
  });

  it("A without a second price: unreviewed tokens are refused", () => {
    const result = evaluateAirdrop(exampleA({ secondPriceDiffBps: null }));
    expect(result.verdict).toBe("refused");
    expect(result.refusal?.code).toBe("unknown_token");
    expect(result.rulesPassed).toEqual(["pool_ok", "impact_ok", "value_ok", "limit_ok"]);
  });

  it("C: thin pool", () => {
    const result = evaluateAirdrop(
      exampleA({ quoteTinybar: "2070000000", pool: { poolId: "0.0.8", reserveHbarTinybar: (25n * HBAR).toString(), reserveToken: "100000000000" } }),
    );
    expect(result.refusal).toEqual({ code: "thin_pool", params: { poolHbar: "25", min: "50,000" } });
    expect(renderRefusal(result.refusal!)).toBe("Pool too small: 25 HBAR. Rell needs 50,000.");
    expect(result.candidates).toEqual([]);
  });

  it("D: reviewed token worth 0.01 HBAR fails rule 7", () => {
    const result = evaluateAirdrop(exampleA({ token: token({ reviewed: true }), quoteTinybar: "1000000" }));
    expect(result.refusal).toEqual({ code: "fees_exceed_value", params: { fees: "0.02", value: "0.01" } });
    expect(renderRefusal(result.refusal!)).toBe("Costs about 0.02 HBAR to get about 0.01.");
  });

  it("H: a fresh quote under the approved minimum is refused", () => {
    const minOut = BigInt(evaluateAirdrop(exampleA()).amountOutMin!);
    expect(renderRefusal(checkSlippage(371n * HBAR, minOut)!)).toBe("Price moved. You'd get 371 HBAR, under your minimum of 396.09.");
    expect(checkSlippage(minOut, minOut)).toBeNull();
  });
});

describe("evaluateAirdrop: rule order (12.3)", () => {
  it("1. lure beats everything", () => {
    const result = evaluateAirdrop(
      exampleA({
        token: token({ name: "Hederɑ Rewɑrd", memo: "Clɑim incentive rewɑrds 100,000ℏ ɑt hxxps://hederɑnet᎐ɑpp", deleted: true }),
      }),
    );
    expect(result.refusal).toEqual({ code: "lure", params: {} });
    expect(result.lure).toEqual({ rule: "word", field: "name", word: "reward" });
  });

  it("2. impersonation", () => {
    const result = evaluateAirdrop(exampleA({ token: token({ symbol: "ＳＡＵＣＥ", name: "Sauce" }) }));
    expect(result.refusal).toEqual({ code: "impersonation", params: { symbol: "SAUCE", id: "0.0.9000001", realId: "0.0.731861" } });
  });

  it("3. deleted or paused token", () => {
    expect(evaluateAirdrop(exampleA({ token: token({ deleted: true }) })).refusal?.code).toBe("unknown_token");
    expect(evaluateAirdrop(exampleA({ token: token({ paused: true }) })).refusal?.code).toBe("unknown_token");
  });

  it("4. sender gone", () => {
    const result = evaluateAirdrop(exampleA({ senders: [{ accountId: "0.0.7", amount: "100", senderHolds: false }] }));
    expect(result.refusal).toEqual({ code: "sender_gone", params: {} });
  });

  it("4. drops senders that no longer hold and claims the rest", () => {
    const result = evaluateAirdrop(
      exampleA({
        senders: [
          { accountId: "0.0.7000001", amount: "79600000000", senderHolds: true },
          { accountId: "0.0.7000002", amount: "5", senderHolds: false },
        ],
      }),
    );
    expect(result.claimAmount).toBe("79600000000");
    expect(result.claimSenders).toEqual(["0.0.7000001"]);
    expect(result.notes).toContain("sender_dropped");
  });

  it("4. offers no claim while a sender is unchecked (AC3.3)", () => {
    const result = evaluateAirdrop(exampleA({ senders: [{ accountId: "0.0.7", amount: "79600000000", senderHolds: null }] }));
    expect(result.verdict).toBe("leave");
    expect(result.candidates.map((c) => c.code)).toEqual(["leave"]);
    expect(result.notes).toContain("sender_unchecked");
  });

  it("5. no listing, no pool or no quote", () => {
    expect(evaluateAirdrop(exampleA({ listed: false })).refusal?.code).toBe("unknown_token");
    expect(evaluateAirdrop(exampleA({ pool: null })).refusal?.code).toBe("unknown_token");
    expect(evaluateAirdrop(exampleA({ quoteTinybar: null })).refusal?.code).toBe("unknown_token");
  });

  it("6. custom fees", () => {
    expect(evaluateAirdrop(exampleA({ token: token({ hasCustomFees: true }) })).refusal).toEqual({ code: "custom_fee_token", params: {} });
  });
});

describe("evaluateAirdrop: swap thresholds (12.4)", () => {
  it("reviewed tokens need 10,000 HBAR of pool, unreviewed 50,000", () => {
    const pool = { poolId: "0.0.8", reserveHbarTinybar: (20_000n * HBAR).toString(), reserveToken: "1000000000000000" };
    expect(evaluateAirdrop(exampleA({ pool })).refusal).toEqual({ code: "thin_pool", params: { poolHbar: "20,000", min: "50,000" } });
    const reviewed = evaluateAirdrop(exampleA({ pool, token: token({ reviewed: true }) }));
    expect(reviewed.candidates.map((c) => c.code)).toEqual(["leave", "claim_swap", "claim_keep"]);
  });

  it("refuses price impact above the owner limit", () => {
    const pool = { poolId: "0.0.8", reserveHbarTinybar: (60_000n * HBAR).toString(), reserveToken: "1000000000000" };
    const result = evaluateAirdrop(exampleA({ pool }));
    expect(result.refusal).toEqual({ code: "price_impact", params: { impact: "7.38", max: "1.5" } });
    expect(renderRefusal(result.refusal!)).toBe("Selling would move the price 7.38%. Your limit is 1.5%.");
  });

  it("refuses expected HBAR under max(20, 5 x fees)", () => {
    const result = evaluateAirdrop(exampleA({ pool: deepPool, quoteTinybar: (19n * HBAR).toString() }));
    expect(result.refusal).toEqual({ code: "fees_exceed_value", params: { fees: "3.06", value: "19" } });
    expect(evaluateAirdrop(exampleA({ pool: deepPool, quoteTinybar: (20n * HBAR).toString() })).verdict).toBe("do");
  });

  it("uses five times the fees when that is above 20 HBAR", () => {
    const fees = { ...exampleA().fees, swapTokenToHbar: 1_000_000_000n };
    const result = evaluateAirdrop(exampleA({ pool: deepPool, fees, quoteTinybar: (40n * HBAR).toString() }));
    expect(result.refusal?.code).toBe("fees_exceed_value");
  });

  it("refuses second prices more than 5% apart", () => {
    expect(evaluateAirdrop(exampleA({ secondPriceDiffBps: 500 })).verdict).toBe("do");
    const result = evaluateAirdrop(exampleA({ secondPriceDiffBps: -620 }));
    expect(renderRefusal(result.refusal!)).toBe("Two price sources differ by 6.2%.");
  });

  it("lets reviewed tokens through without a second price", () => {
    expect(evaluateAirdrop(exampleA({ token: token({ reviewed: true }), secondPriceDiffBps: null })).rulesPassed).toContain("price_ok");
  });

  it("refuses a sale over the limits", () => {
    const big = exampleA({ pool: deepPool, quoteTinybar: (1_500n * HBAR).toString() });
    expect(evaluateAirdrop(big).refusal?.params.limitName).toBe("per-action");
    const daily = exampleA({ spendLedger: [{ at: NOW - 1000, tinybar: 1_800n * HBAR }] });
    expect(evaluateAirdrop(daily).refusal).toEqual({ code: "over_limit", params: { amount: "2,200.1", limitName: "daily", limit: "2,000" } });
  });

  it("sets amountOutMin from the owner slippage, rounded down to 0.01 HBAR", () => {
    expect(amountOutMinFor(40_010_000_000n, 100)).toBe(39_609_000_000n);
    expect(amountOutMinFor(40_010_000_000n, 300)).toBe(38_809_000_000n);
    expect(evaluateAirdrop(exampleA({ limits: { ...exampleA().limits, slippageBps: 50 } })).amountOutMin).toBe("39809000000");
  });

  it("computes impact as amountIn / (reserveIn + amountIn), rounded up", () => {
    expect(priceImpactBps(1n, 9_999n)).toBe(1n);
    expect(priceImpactBps(100n, 0n)).toBe(10_000n);
  });
});

describe("evaluateAirdrop: keep, control keys and NFTs", () => {
  it("offers claim_keep for reviewed tokens even when the sale fails, with the reason the sale is off", () => {
    const result = evaluateAirdrop(
      exampleA({
        token: token({ reviewed: true }),
        quoteTinybar: (5n * HBAR).toString(),
      }),
    );
    expect(result.verdict).toBe("do");
    expect(result.refusal).toBeNull();
    expect(result.swapRefusal?.code).toBe("fees_exceed_value");
    expect(result.candidates.map((c) => c.code)).toEqual(["leave", "claim_keep"]);
    expect(result.notes).toContain("price_exposure");
    expect(result.amountOutMin).toBeNull();
  });

  it("never offers claim_keep for an unreviewed token, whatever its keys (13.4)", () => {
    const result = evaluateAirdrop(exampleA({ token: token({ keys: { admin: true, supply: true, freeze: true, wipe: true, pause: false, kyc: false } }) }));
    expect(result.candidates.map((c) => c.code)).toEqual(["leave", "claim_swap"]);
    expect(result.notes).toContain("control_keys");
  });

  it("defaults NFTs to leave and lets the owner claim a clean one (AC3.2)", () => {
    const nft = exampleA({ isNft: true, serialNumbers: [1, 2], listed: false, pool: null, quoteTinybar: null });
    const result = evaluateAirdrop(nft);
    expect(result.verdict).toBe("leave");
    expect(result.candidates.map((c) => c.code)).toEqual(["leave", "claim_keep"]);
    expect(result.candidates[1]?.params.serials).toBe("1,2");
  });

  it("keeps an unreviewed NFT with a wipe key to leave only", () => {
    const keys = { admin: false, supply: false, freeze: false, wipe: true, pause: false, kyc: false };
    const result = evaluateAirdrop(exampleA({ isNft: true, token: token({ keys }), pool: null, quoteTinybar: null }));
    expect(result.candidates.map((c) => c.code)).toEqual(["leave"]);
  });

  it("still applies the safety rules to NFTs", () => {
    expect(evaluateAirdrop(exampleA({ isNft: true, token: token({ memo: "claim at nft.example" }) })).refusal?.code).toBe("lure");
  });

  it("rejects malformed amounts", () => {
    expect(() => evaluateAirdrop(exampleA({ quoteTinybar: "400.1" }))).toThrow(TypeError);
  });
});
