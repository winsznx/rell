import { describe, expect, it } from "vitest";
import { claimSwapFees, DEFAULT_FEES, feeEstimates } from "../src/fees.ts";

describe("fees (4.3)", () => {
  it("defaults to the measured table in tinybar", () => {
    expect(DEFAULT_FEES).toEqual({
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
    });
  });

  it("lets live medians override single entries", () => {
    const fees = feeEstimates({ claim: "2000000", approve: 120_000_000n });
    expect(fees.claim).toBe(2_000_000n);
    expect(fees.approve).toBe(120_000_000n);
    expect(fees.swapTokenToHbar).toBe(DEFAULT_FEES.swapTokenToHbar);
    expect(DEFAULT_FEES.claim).toBe(1_900_000n);
  });

  it("rejects malformed medians", () => {
    expect(() => feeEstimates({ claim: "1.5" })).toThrow(TypeError);
    expect(() => feeEstimates({ claim: -1n })).toThrow(RangeError);
  });

  it("sums the claim and swap plan", () => {
    expect(claimSwapFees(DEFAULT_FEES)).toBe(305_900_000n);
  });
});
