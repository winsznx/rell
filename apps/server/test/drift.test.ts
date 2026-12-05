import { describe, expect, it } from "vitest";
import { unchangedFindings, withinTolerance } from "../src/decisions.ts";

describe("proposal drift tolerance (AC13.3)", () => {
  it("keeps a proposal whose minimum moved less than 0.5%", () => {
    // #given
    const before = { tokenId: "0.0.1", amountOutMin: "1000000000", quoteTinybar: "1010000000" };
    // #then
    expect(withinTolerance(before, { ...before, amountOutMin: "996000000", quoteTinybar: "1006000000" })).toBe(true);
  });

  it("withdraws a proposal whose minimum moved more than 0.5%", () => {
    // #given
    const before = { tokenId: "0.0.1", amountOutMin: "1000000000" };
    // #then
    expect(withinTolerance(before, { ...before, amountOutMin: "990000000" })).toBe(false);
  });

  it("withdraws a proposal when any other parameter changed", () => {
    // #then
    expect(withinTolerance({ nodeId: "3" }, { nodeId: "4" })).toBe(false);
  });
});

describe("unchanged findings skip the model", () => {
  const candidate = (id: string, params: Record<string, string>) => ({ id, code: id as "leave", params, feeTinybar: "0", safetyRank: 0 });
  const finding = (min: string) => ({ id: "f1", candidates: [candidate("leave", {}), candidate("claim_swap", { amountOutMin: min })] }) as unknown as import("@rell/core").Finding;
  const row = (state: string, min: string) => ({ findingId: "f1", state, finding: finding(min) }) as unknown as Parameters<typeof unchangedFindings>[1][number];

  it("skips a finding whose numbers moved less than the tolerance", () => {
    // #then
    expect(unchangedFindings([finding("1000000000")], [row("proposed", "1002000000")]).has("f1")).toBe(true);
  });

  it("sends a finding to the model when its numbers drifted", () => {
    // #then
    expect(unchangedFindings([finding("1000000000")], [row("proposed", "1100000000")]).has("f1")).toBe(false);
  });

  it("sends a finding to the model when the last attempt was held", () => {
    // #then
    expect(unchangedFindings([finding("1000000000")], [row("held", "1000000000")]).has("f1")).toBe(false);
  });
});
