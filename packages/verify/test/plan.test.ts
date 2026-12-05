import type { Candidate, Finding } from "@rell/core";
import { describe, expect, it } from "vitest";
import { planFor } from "../src/plan.ts";

function airdrop(candidate: Candidate): Finding {
  return {
    id: "f1", accountId: "0.0.11744099", network: "testnet", kind: "airdrop", fingerprint: "airdrop:0.0.1183558", verdict: "do", refusal: null,
    candidates: [candidate], codeReason: "", inputs: [], risk: [],
    data: {
      kind: "airdrop",
      token: { tokenId: "0.0.1183558", name: "SAUCE", symbol: "SAUCE", memo: "", decimals: 6, reviewed: true, deleted: false, paused: false, hasCustomFees: false, keys: { admin: false, supply: false, freeze: false, wipe: false, pause: false, kyc: false } },
      amount: "1340000000", senders: [{ accountId: "0.0.11743902", amount: "1340000000", senderHolds: true }], serialNumbers: [], isNft: false, pool: null, quoteTinybar: null, priceImpactBps: null, secondPriceDiffBps: null,
    },
  };
}

const swap: Candidate = { id: "claim_swap", code: "claim_swap", feeTinybar: "0", safetyRank: 1, params: { tokenId: "0.0.1183558", amountIn: "1340000000", quoteTinybar: "2399258968", amountOutMin: "2375000000", poolId: "0.0.2656382", senders: "0.0.11743902" } };

describe("planFor (PRD 10.3)", () => {
  it("plans claim, exact approval to the fixed router, then swap to the card's minimum", () => {
    // #when
    const plan = planFor(airdrop(swap), swap);
    // #then
    expect(plan).toEqual([
      { kind: "claim", airdrops: [{ senderId: "0.0.11743902", tokenId: "0.0.1183558" }] },
      { kind: "approve", tokenId: "0.0.1183558", spender: "0.0.19264", amount: "1340000000" },
      { kind: "swap", router: "0.0.19264", tokenIn: "0.0.1183558", whbar: "0.0.15058", amountIn: "1340000000", minOut: "2375000000" },
    ]);
  });

  it("sends nothing for leave", () => {
    // #given
    const leave: Candidate = { id: "leave", code: "leave", feeTinybar: "0", safetyRank: 0, params: {} };
    // #then
    expect(planFor(airdrop(leave), leave)).toEqual([]);
  });

  it("refuses to plan a swap with missing parameters", () => {
    // #given
    const broken: Candidate = { ...swap, params: { tokenId: "0.0.1183558" } };
    // #then
    expect(() => planFor(airdrop(broken), broken)).toThrow(/missing parameters/);
  });

  it("plans a single staking update for native staking", () => {
    // #given
    const stake: Candidate = { id: "native_stake", code: "native_stake", feeTinybar: "0", safetyRank: 1, params: { nodeId: "3" } };
    // #then
    expect(planFor(airdrop(stake), stake)).toEqual([{ kind: "stake", nodeId: 3 }]);
  });
});
