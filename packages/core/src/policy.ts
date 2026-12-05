import { z } from "zod";
import { safestOf } from "./candidates.ts";
import { defang } from "./display.ts";
import type { Candidate, CheckResult, Refusal } from "./types.ts";
import { formatHbar } from "./units.ts";

export const REASON_MAX = 280;

/** Scout output (12.2). */
export const SCOUT_OUTPUT = z.strictObject({
  findingId: z.string().min(1),
  candidateId: z.string().min(1),
  reason: z.string().min(1).max(REASON_MAX),
  confidence: z.enum(["low", "medium", "high"]),
});

/** Checker output (12.2). */
export const CHECKER_OUTPUT = z.strictObject({
  findingId: z.string().min(1),
  verdict: z.enum(["agree", "veto", "safer"]),
  candidateId: z.string().min(1).optional(),
  reason: z.string().min(1).max(REASON_MAX),
});

export type ScoutOutput = z.infer<typeof SCOUT_OUTPUT>;
export type CheckerOutput = z.infer<typeof CHECKER_OUTPUT>;

export type ModelOutputError = "invalid_output" | "finding_mismatch" | "unknown_candidate" | "no_candidates";

export type ScoutDecision =
  | {
      ok: true;
      findingId: string;
      candidateId: string;
      reason: string;
      confidence: ScoutOutput["confidence"];
      /** Low confidence on anything but the safest option turned it into the safest. */
      lowered: boolean;
    }
  | { ok: false; error: ModelOutputError };

export interface ModelCheckOptions {
  findingId?: string;
}

/** AC9.1: the choice must be one of code's candidates; low confidence falls back to the safest. */
export function applyScout(
  candidates: readonly Candidate[],
  output: unknown,
  options: ModelCheckOptions = {},
): ScoutDecision {
  const parsed = SCOUT_OUTPUT.safeParse(output);
  if (!parsed.success) return { ok: false, error: "invalid_output" };
  const scout = parsed.data;
  if (options.findingId !== undefined && scout.findingId !== options.findingId) return { ok: false, error: "finding_mismatch" };
  const safest = safestOf(candidates);
  if (safest === null) return { ok: false, error: "no_candidates" };
  if (!candidates.some((c) => c.id === scout.candidateId)) return { ok: false, error: "unknown_candidate" };
  const lowered = scout.confidence === "low" && scout.candidateId !== safest.id;
  return {
    ok: true,
    findingId: scout.findingId,
    candidateId: lowered ? safest.id : scout.candidateId,
    reason: scout.reason,
    confidence: scout.confidence,
    lowered,
  };
}

export type CheckerDecision =
  | {
      ok: true;
      verdict: CheckerOutput["verdict"];
      /** Final candidate, or null after a veto. */
      candidateId: string | null;
      refusal: Refusal | null;
      /** Checker moved the choice toward the safer end. */
      moved: boolean;
      /** Checker named a riskier candidate; ignored, since it may only agree, veto or move safer. */
      widenRejected: boolean;
    }
  | { ok: false; error: ModelOutputError };

export function checkerVetoRefusal(reason: string): Refusal {
  const text = defang(reason).replace(/\s+/gu, " ").trim();
  return { code: "checker_veto", params: { reason: Array.from(text).slice(0, REASON_MAX).join("") } };
}

/** AC9.2: agree, veto, or move toward the safer end. A veto always wins. */
export function applyChecker(
  candidates: readonly Candidate[],
  scoutCandidateId: string,
  output: unknown,
  options: ModelCheckOptions = {},
): CheckerDecision {
  const parsed = CHECKER_OUTPUT.safeParse(output);
  if (!parsed.success) return { ok: false, error: "invalid_output" };
  const checker = parsed.data;
  if (options.findingId !== undefined && checker.findingId !== options.findingId) return { ok: false, error: "finding_mismatch" };

  if (checker.verdict === "veto") {
    return { ok: true, verdict: "veto", candidateId: null, refusal: checkerVetoRefusal(checker.reason), moved: false, widenRejected: false };
  }

  const scoutChoice = candidates.find((c) => c.id === scoutCandidateId);
  if (!scoutChoice) return { ok: false, error: "unknown_candidate" };
  if (checker.candidateId === undefined) {
    if (checker.verdict === "safer") return { ok: false, error: "invalid_output" };
    return { ok: true, verdict: "agree", candidateId: scoutChoice.id, refusal: null, moved: false, widenRejected: false };
  }

  const named = candidates.find((c) => c.id === checker.candidateId);
  if (!named) return { ok: false, error: "unknown_candidate" };
  if (named.safetyRank < scoutChoice.safetyRank) {
    return { ok: true, verdict: "safer", candidateId: named.id, refusal: null, moved: true, widenRejected: false };
  }
  return {
    ok: true,
    verdict: "agree",
    candidateId: scoutChoice.id,
    refusal: null,
    moved: false,
    widenRejected: named.safetyRank > scoutChoice.safetyRank,
  };
}

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

function normalizeNumber(raw: string): string {
  const plain = raw.replace(/,/g, "");
  return plain.includes(".") ? plain.replace(/\.?0+$/, "") : plain.replace(/^0+(?=\d)/, "");
}

function numbersIn(text: string): string[] {
  return [...text.matchAll(NUMBER)].map((m) => normalizeNumber(m[0]));
}

function collectFactNumbers(value: unknown, into: Set<string>): void {
  if (typeof value === "string") {
    for (const n of numbersIn(value)) into.add(n);
  } else if (typeof value === "number" || typeof value === "bigint") {
    for (const n of numbersIn(value.toString())) into.add(n);
  } else if (Array.isArray(value)) {
    for (const item of value) collectFactNumbers(item, into);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) collectFactNumbers(item, into);
  }
}

/** 12.2: every number in the reason must appear in the facts given to the model, or the template replaces it. */
export function checkReasonNumbers(reason: string, facts: unknown, template: string): { reason: string; replaced: boolean } {
  const known = new Set<string>();
  collectFactNumbers(facts, known);
  const ok = numbersIn(reason).every((n) => known.has(n));
  return ok ? { reason, replaced: false } : { reason: template, replaced: true };
}

/** Drift between approval and submission (12.4): refuse when the fresh quote is under the signed minimum. */
export function checkSlippage(freshQuoteTinybar: bigint, minOutTinybar: bigint): Refusal | null {
  if (freshQuoteTinybar >= minOutTinybar) return null;
  return { code: "slippage", params: { now: formatHbar(freshQuoteTinybar, "exact"), min: formatHbar(minOutTinybar, "exact") } };
}

function toEpochMs(value: string | number): number {
  return typeof value === "number" ? value : Date.parse(value);
}

/** Refuses anything older than `minutes`, and anything whose time cannot be read. */
export function checkStale(createdAt: string | number, now: string | number, minutes: number): Refusal | null {
  const age = toEpochMs(now) - toEpochMs(createdAt);
  if (Number.isFinite(age) && age <= minutes * 60_000) return null;
  return { code: "stale", params: { minutes: String(minutes) } };
}

/** AC2.2: only single ED25519 or ECDSA keys can act. Key lists, thresholds and unknown keys are look-only. */
export function checkKeyType(keyType: CheckResult["keyType"]): Refusal | null {
  return keyType === "ED25519" || keyType === "ECDSA_SECP256K1" ? null : { code: "key_type", params: {} };
}

/**
 * AC10.1 and AC10.2: decoded transaction fields against what the card showed. Any missing,
 * extra or different field refuses.
 */
export function checkTxMatch(expected: Readonly<Record<string, string>>, actual: Readonly<Record<string, string>>): Refusal | null {
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const key of keys) {
    if (expected[key] !== actual[key]) return { code: "tx_mismatch", params: {} };
  }
  return null;
}
