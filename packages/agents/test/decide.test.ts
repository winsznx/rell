import type { Finding } from "@rell/core";
import { describe, expect, it } from "vitest";
import { decide, modelInputFor } from "../src/decide.ts";
import { type ModelReply, RecordedDecisionModel, UnavailableDecisionModel, inputHashOf } from "../src/model.ts";
import { CHECKER_SYSTEM, SCOUT_SYSTEM } from "../src/prompts.ts";

const OPTIONS = { scoutModel: "claude-opus-5-5", checkerModel: "claude-sonnet-5-5" };

function airdropFinding(): Finding {
  return {
    id: "f_sauce",
    accountId: "0.0.11744099",
    network: "testnet",
    kind: "airdrop",
    fingerprint: "airdrop:0.0.1183558",
    verdict: "do",
    refusal: null,
    codeReason: "Reviewed token with a deep pool. Selling far outweighs the fees.",
    inputs: [
      { label: "Quote for 1340 SAUCE", value: "23.99", unit: "HBAR", source: "saucerswap_router", network: "testnet", readAt: "2026-12-05T11:00:00Z" },
      { label: "Pool HBAR side", value: "76295", unit: "HBAR", source: "saucerswap_api", network: "testnet", readAt: "2026-12-05T11:00:00Z" },
    ],
    risk: [],
    candidates: [
      { id: "c_leave", code: "leave", params: {}, feeTinybar: "0", safetyRank: 0 },
      { id: "c_swap", code: "claim_swap", params: { minOut: "2375266378" }, feeTinybar: "276000000", safetyRank: 1 },
      { id: "c_keep", code: "claim_keep", params: {}, feeTinybar: "2210529", safetyRank: 2 },
    ],
    data: {
      kind: "airdrop",
      token: { tokenId: "0.0.1183558", name: "SAUCE", symbol: "SAUCE", memo: "", decimals: 6, reviewed: true, deleted: false, paused: false, hasCustomFees: false, keys: { admin: false, supply: false, freeze: false, wipe: false, pause: false, kyc: false } },
      amount: "1340000000",
      senders: [{ accountId: "0.0.11743902", amount: "1340000000", senderHolds: true }],
      serialNumbers: [],
      isNft: false,
      pool: { poolId: "0.0.2656382", reserveHbarTinybar: "7629580547169", reserveToken: "4247045355638" },
      quoteTinybar: "2399258968",
      priceImpactBps: 3,
      secondPriceDiffBps: null,
    },
  };
}

function replyFor(role: "scout" | "checker", findings: Finding[], output: unknown): ModelReply {
  const input = { findings: findings.map(modelInputFor) };
  const system = role === "scout" ? SCOUT_SYSTEM : CHECKER_SYSTEM;
  return { role, model: role === "scout" ? OPTIONS.scoutModel : OPTIONS.checkerModel, inputHash: inputHashOf(role, system, input), output, stopReason: "end_turn", at: "2026-12-05T11:00:00Z" };
}

const scoutPicksSwap = { choices: [{ findingId: "f_sauce", candidateId: "c_swap", reason: "Sells for about 23.99 HBAR from a 76295 HBAR pool.", confidence: "high" }] };

describe("decide (T-F9)", () => {
  it("rejects a Scout choice outside the candidate list (T-F9-1)", async () => {
    // #given
    const findings = [airdropFinding()];
    const scout = replyFor("scout", findings, { choices: [{ findingId: "f_sauce", candidateId: "c_send_everything", reason: "x", confidence: "high" }] });
    const checker = replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_swap", veto: false, reason: "ok" }] });
    // #when
    const result = await decide(findings, new RecordedDecisionModel([scout, checker]), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "held", heldBecause: "invalid_output", candidateId: null });
  });

  it("never lets Checker move the choice to a riskier candidate (T-F9-2)", async () => {
    // #given
    const findings = [airdropFinding()];
    const scout = replyFor("scout", findings, scoutPicksSwap);
    const checker = replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_keep", veto: false, reason: "Keep it." }] });
    // #when
    const result = await decide(findings, new RecordedDecisionModel([scout, checker]), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "proposed", candidateId: "c_swap", chosenBy: "scout" });
  });

  it("moves to the safer candidate when Checker picks one", async () => {
    // #given
    const findings = [airdropFinding()];
    const scout = replyFor("scout", findings, scoutPicksSwap);
    const checker = replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_leave", veto: false, reason: "Leave it for now." }] });
    // #when
    const result = await decide(findings, new RecordedDecisionModel([scout, checker]), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "proposed", candidateId: "c_leave", chosenBy: "checker" });
  });

  it("records a veto as no transaction", async () => {
    // #given
    const findings = [airdropFinding()];
    const scout = replyFor("scout", findings, scoutPicksSwap);
    const checker = replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_swap", veto: true, reason: "Value is close to the fees." }] });
    // #when
    const result = await decide(findings, new RecordedDecisionModel([scout, checker]), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "vetoed", candidateId: null, refusal: { code: "checker_veto" } });
  });

  it("reproduces the same proposals from the same inputs and recorded replies (T-F9-3)", async () => {
    // #given
    const findings = [airdropFinding()];
    const replies = [replyFor("scout", findings, scoutPicksSwap), replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_swap", veto: false, reason: "Agree." }] })];
    // #when
    const first = await decide(findings, new RecordedDecisionModel(replies), OPTIONS);
    const second = await decide(findings, new RecordedDecisionModel(replies), OPTIONS);
    // #then
    expect(second.outcomes).toEqual(first.outcomes);
  });

  it("proposes nothing when the model is unavailable (T-F9-4)", async () => {
    // #given
    const findings = [airdropFinding()];
    // #when
    const result = await decide(findings, new UnavailableDecisionModel(), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "held", heldBecause: "model_unavailable", candidateId: null });
  });

  it("replaces a reason that cites a number not in the facts", async () => {
    // #given
    const findings = [airdropFinding()];
    const scout = replyFor("scout", findings, { choices: [{ findingId: "f_sauce", candidateId: "c_swap", reason: "Sells for about 999 HBAR.", confidence: "high" }] });
    const checker = replyFor("checker", findings, { verdicts: [{ findingId: "f_sauce", candidateId: "c_swap", veto: false, reason: "Agree." }] });
    // #when
    const result = await decide(findings, new RecordedDecisionModel([scout, checker]), OPTIONS);
    // #then
    expect(result.outcomes[0]?.scout).toMatchObject({ reasonReplaced: true, reason: airdropFinding().codeReason });
  });

  it("never sends a refused finding to a model", async () => {
    // #given
    const refused: Finding = { ...airdropFinding(), id: "f_lure", verdict: "refused", candidates: [], refusal: { code: "lure", params: {} } };
    // #when
    const result = await decide([refused], new UnavailableDecisionModel(), OPTIONS);
    // #then
    expect(result.outcomes[0]).toMatchObject({ state: "refused", refusal: { code: "lure" } });
  });
});
