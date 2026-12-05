import { describe, expect, it } from "vitest";
import { withinTolerance } from "../src/decisions.ts";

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
