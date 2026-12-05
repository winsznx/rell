import { describe, expect, it } from "vitest";
import { evaluateAllowance, MAINNET_SPENDERS, type AllowanceInput } from "../src/allowance.ts";
import { DEFAULT_FEES } from "../src/fees.ts";
import { HBAR } from "./fixtures.ts";

const ROUTER = "0.0.3045981";

function input(overrides: Partial<AllowanceInput> = {}): AllowanceInput {
  return {
    allowanceType: "token",
    spenderId: ROUTER,
    registry: MAINNET_SPENDERS,
    remaining: "0",
    unlimited: false,
    ownerBalance: "0",
    tokenPrice: { tinybarPerToken: HBAR.toString(), decimals: 6 },
    lastUseDaysAgo: null,
    fees: DEFAULT_FEES,
    ...overrides,
  };
}

const codes = (overrides: Partial<AllowanceInput>): string[] => evaluateAllowance(input(overrides)).candidates.map((c) => c.code);

describe("evaluateAllowance (12.6)", () => {
  it("F: unlimited HBAR allowance to an unknown contract with 900 HBAR is revoke only", () => {
    const result = evaluateAllowance(
      input({ allowanceType: "hbar", spenderId: "0.0.666", unlimited: true, ownerBalance: (900n * HBAR).toString(), tokenPrice: null }),
    );
    expect(result.reachableTinybar).toBe((900n * HBAR).toString());
    expect(result.spender).toEqual({ accountId: "0.0.666", name: "unknown", label: "Unknown contract 0.0.666" });
    expect(result.candidates.map((c) => [c.code, c.safetyRank, c.feeTinybar])).toEqual([["revoke", 0, "118000000"]]);
    expect(result.verdict).toBe("do");
  });

  it("G: known router, token no longer held, is keep only and warns about the large limit", () => {
    const result = evaluateAllowance(input({ remaining: "5000000000" }));
    expect(result.reachableTinybar).toBe("0");
    expect(result.candidates.map((c) => c.code)).toEqual(["keep"]);
    expect(result.notes).toEqual(["not_worth_fee", "large_limit"]);
    expect(result.verdict).toBe("leave");
    expect(result.spender.name).toBe("saucerswap_router");
  });

  it("revokes WHBAR contract and deprecated router allowances whatever they reach", () => {
    expect(codes({ spenderId: "0.0.1456985" })).toEqual(["revoke"]);
    expect(codes({ spenderId: "0.0.1461860" })).toEqual(["revoke"]);
  });

  it("offers revoke or keep for an unknown spender that reaches nothing", () => {
    expect(codes({ spenderId: "0.0.666", remaining: "100", ownerBalance: "0" })).toEqual(["revoke", "keep"]);
  });

  it("revokes an NFT approval for all serials to an unknown spender while any are held", () => {
    expect(codes({ allowanceType: "nft_all", spenderId: "0.0.666", ownerBalance: "3", tokenPrice: null })).toEqual(["revoke"]);
    expect(codes({ allowanceType: "nft_all", spenderId: "0.0.666", ownerBalance: "0", tokenPrice: null })).toEqual(["revoke", "keep"]);
  });

  it("keeps a known spender under twice the revoke fee, without a warning for a small limit", () => {
    const result = evaluateAllowance(input({ remaining: "2000000", ownerBalance: "2000000" }));
    expect(result.reachableTinybar).toBe((2n * HBAR).toString());
    expect(result.candidates.map((c) => c.code)).toEqual(["keep"]);
    expect(result.notes).toEqual(["not_worth_fee"]);
  });

  it("orders known spender candidates by recent use", () => {
    const reachable = { remaining: "10000000", ownerBalance: "50000000" };
    expect(codes({ ...reachable, lastUseDaysAgo: 45 })).toEqual(["revoke", "keep"]);
    expect(codes({ ...reachable, lastUseDaysAgo: null })).toEqual(["revoke", "keep"]);
    expect(codes({ ...reachable, lastUseDaysAgo: 10 })).toEqual(["keep", "revoke"]);
  });

  it("reaches min(remaining, balance), or the whole balance when unlimited", () => {
    expect(evaluateAllowance(input({ remaining: "10000000", ownerBalance: "50000000" })).reachableUnits).toBe("10000000");
    expect(evaluateAllowance(input({ unlimited: true, ownerBalance: "50000000" })).reachableUnits).toBe("50000000");
  });

  it("treats an unpriced token reach as worth revoking", () => {
    const result = evaluateAllowance(input({ remaining: "10", ownerBalance: "10", tokenPrice: null }));
    expect(result.reachableTinybar).toBeNull();
    expect(result.notes).toEqual(["value_unknown"]);
    expect(result.candidates.map((c) => c.code)).toEqual(["revoke", "keep"]);
  });
});
