import type { Candidate, CandidateCode, FindingKind } from "./types.ts";

/**
 * Section 12.1 safety order per finding kind, safest first. In this build idle HBAR offers
 * `no_change` and `native_stake` (2.0); the deposit codes keep their place for the inspector.
 */
export const SAFETY_ORDER: Readonly<Record<FindingKind, readonly CandidateCode[]>> = {
  airdrop: ["leave", "claim_swap", "claim_keep"],
  idle_hbar: ["no_change", "no_deposit", "native_stake", "deposit"],
  allowance: ["revoke", "keep"],
  native_stake: ["no_change", "native_stake"],
};

export const DEPOSIT_STEPS_PCT = [25, 50, 75, 100] as const;

export function safetyRankOf(kind: FindingKind, code: CandidateCode, depositPct?: number): number {
  const index = SAFETY_ORDER[kind].indexOf(code);
  if (index < 0) throw new RangeError(`${code} is not a ${kind} candidate`);
  if (code !== "deposit" || depositPct === undefined) return index;
  const step = DEPOSIT_STEPS_PCT.findIndex((pct) => pct === depositPct);
  if (step < 0) throw new RangeError(`deposit percent ${depositPct} is not one of ${DEPOSIT_STEPS_PCT.join(", ")}`);
  return index + step;
}

export function makeCandidate(
  kind: FindingKind,
  code: CandidateCode,
  feeTinybar: bigint,
  params: Record<string, string> = {},
): Candidate {
  return { id: code, code, params, feeTinybar: feeTinybar.toString(), safetyRank: safetyRankOf(kind, code) };
}

export function safestOf(candidates: readonly Candidate[]): Candidate | null {
  return candidates.reduce<Candidate | null>((best, c) => (best === null || c.safetyRank < best.safetyRank ? c : best), null);
}
