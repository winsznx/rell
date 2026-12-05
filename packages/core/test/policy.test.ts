import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeCandidate } from "../src/candidates.ts";
import {
  applyChecker,
  applyScout,
  checkKeyType,
  checkReasonNumbers,
  checkStale,
  checkTxMatch,
  checkerVetoRefusal,
  REASON_MAX,
} from "../src/policy.ts";
import { renderRefusal } from "../src/refusals.ts";

const CANDIDATES = [
  makeCandidate("airdrop", "leave", 0n),
  makeCandidate("airdrop", "claim_swap", 305_900_000n),
  makeCandidate("airdrop", "claim_keep", 1_900_000n),
];

const scout = (candidateId: string, confidence = "high", extra: Record<string, unknown> = {}): unknown => ({
  findingId: "f1",
  candidateId,
  reason: "Deep pool. Selling moves the price under 1%.",
  confidence,
  ...extra,
});

describe("applyScout (AC9.1, 12.2)", () => {
  it("accepts a listed candidate", () => {
    expect(applyScout(CANDIDATES, scout("claim_swap"), { findingId: "f1" })).toMatchObject({
      ok: true,
      candidateId: "claim_swap",
      lowered: false,
    });
  });

  it("rejects anything not in the list, bad shapes and other findings", () => {
    expect(applyScout(CANDIDATES, scout("deposit"))).toEqual({ ok: false, error: "unknown_candidate" });
    expect(applyScout(CANDIDATES, scout("leave", "sure"))).toEqual({ ok: false, error: "invalid_output" });
    expect(applyScout(CANDIDATES, scout("leave", "high", { reason: "x".repeat(REASON_MAX + 1) }))).toEqual({ ok: false, error: "invalid_output" });
    expect(applyScout(CANDIDATES, scout("leave", "high", { extra: 1 }))).toEqual({ ok: false, error: "invalid_output" });
    expect(applyScout(CANDIDATES, scout("leave"), { findingId: "f2" })).toEqual({ ok: false, error: "finding_mismatch" });
    expect(applyScout([], scout("leave"))).toEqual({ ok: false, error: "no_candidates" });
  });

  it("turns low confidence on a riskier option into the safest", () => {
    expect(applyScout(CANDIDATES, scout("claim_keep", "low"))).toMatchObject({ ok: true, candidateId: "leave", lowered: true });
    expect(applyScout(CANDIDATES, scout("leave", "low"))).toMatchObject({ ok: true, candidateId: "leave", lowered: false });
  });
});

const checker = (verdict: string, candidateId?: string): unknown => ({
  findingId: "f1",
  verdict,
  reason: "Second price is missing.",
  ...(candidateId === undefined ? {} : { candidateId }),
});

describe("applyChecker (AC9.2)", () => {
  it("agrees", () => {
    expect(applyChecker(CANDIDATES, "claim_swap", checker("agree"))).toMatchObject({ ok: true, verdict: "agree", candidateId: "claim_swap" });
  });

  it("lets a veto win and produces checker_veto", () => {
    const result = applyChecker(CANDIDATES, "claim_swap", checker("veto", "claim_keep"));
    expect(result).toMatchObject({ ok: true, verdict: "veto", candidateId: null });
    expect(result.ok && renderRefusal(result.refusal!)).toBe("Second agent said no: Second price is missing.");
  });

  it("moves toward the safer end only", () => {
    expect(applyChecker(CANDIDATES, "claim_keep", checker("safer", "leave"))).toMatchObject({ verdict: "safer", candidateId: "leave", moved: true });
    expect(applyChecker(CANDIDATES, "claim_swap", checker("safer", "claim_keep"))).toMatchObject({
      verdict: "agree",
      candidateId: "claim_swap",
      widenRejected: true,
    });
    expect(applyChecker(CANDIDATES, "claim_swap", checker("agree", "leave"))).toMatchObject({ verdict: "safer", candidateId: "leave" });
  });

  it("rejects unknown candidates and a safer verdict without one", () => {
    expect(applyChecker(CANDIDATES, "claim_swap", checker("safer", "deposit"))).toEqual({ ok: false, error: "unknown_candidate" });
    expect(applyChecker(CANDIDATES, "claim_swap", checker("safer"))).toEqual({ ok: false, error: "invalid_output" });
    expect(applyChecker(CANDIDATES, "claim_swap", checker("maybe"))).toEqual({ ok: false, error: "invalid_output" });
  });

  it("never ends riskier than Scout's choice", () => {
    const ids = CANDIDATES.map((c) => c.id);
    fc.assert(
      fc.property(
        fc.constantFrom(...ids),
        fc.constantFrom("agree", "veto", "safer"),
        fc.option(fc.constantFrom(...ids), { nil: undefined }),
        (scoutId, verdict, candidateId) => {
          const result = applyChecker(CANDIDATES, scoutId, checker(verdict, candidateId));
          if (!result.ok || result.candidateId === null) return;
          const rank = (id: string): number => CANDIDATES.find((c) => c.id === id)?.safetyRank ?? -1;
          expect(rank(result.candidateId)).toBeLessThanOrEqual(rank(scoutId));
        },
      ),
    );
  });
});

describe("checkerVetoRefusal", () => {
  it("defangs and caps model text", () => {
    const refusal = checkerVetoRefusal(`see https://x.example\n${"y".repeat(400)}`);
    expect(refusal.params.reason).not.toContain("://");
    expect(Array.from(refusal.params.reason ?? "").length).toBe(REASON_MAX);
  });
});

describe("checkReasonNumbers (12.2)", () => {
  const facts = { quoteHbar: "400.1", poolHbar: 50875, impactPct: "0.79", fees: ["3.06"] };

  it("keeps a reason whose numbers all appear in the facts", () => {
    expect(checkReasonNumbers("Pool holds 50,875 HBAR; impact 0.79% and fees 3.060.", facts, "template")).toEqual({
      reason: "Pool holds 50,875 HBAR; impact 0.79% and fees 3.060.",
      replaced: false,
    });
    expect(checkReasonNumbers("Deep pool, small move.", facts, "template").replaced).toBe(false);
  });

  it("replaces a reason with any invented number", () => {
    expect(checkReasonNumbers("Sells for about 450 HBAR.", facts, "template")).toEqual({ reason: "template", replaced: true });
  });
});

describe("guards", () => {
  it("checkStale", () => {
    const created = "2026-12-05T12:00:00Z";
    expect(checkStale(created, "2026-12-05T12:05:00Z", 5)).toBeNull();
    expect(renderRefusal(checkStale(created, "2026-12-05T12:05:01Z", 5)!)).toBe("Older than 5 minutes. Check again.");
    expect(checkStale("garbage", "2026-12-05T12:00:00Z", 5)?.code).toBe("stale");
  });

  it("checkKeyType", () => {
    expect(checkKeyType("ED25519")).toBeNull();
    expect(checkKeyType("ECDSA_SECP256K1")).toBeNull();
    for (const keyType of ["KEY_LIST", "THRESHOLD", "NONE", null] as const) expect(checkKeyType(keyType)?.code).toBe("key_type");
  });

  it("checkTxMatch", () => {
    const shown = { type: "ContractCall", contract: "0.0.19264", amountIn: "100", minOut: "39609000000" };
    expect(checkTxMatch(shown, { ...shown })).toBeNull();
    expect(checkTxMatch(shown, { ...shown, minOut: "1" })?.code).toBe("tx_mismatch");
    expect(checkTxMatch(shown, { ...shown, recipient: "0.0.666" })?.code).toBe("tx_mismatch");
    const { minOut: _dropped, ...missing } = shown;
    expect(checkTxMatch(shown, missing)?.code).toBe("tx_mismatch");
  });
});
