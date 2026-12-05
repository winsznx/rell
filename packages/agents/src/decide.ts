import {
  type AgentChoice,
  type Candidate,
  type Finding,
  type Refusal,
  applyChecker,
  applyScout,
  checkReasonNumbers,
  formatHbar,
  tokenTextForModel,
} from "@rell/core";
import { z } from "zod";
import type { DecisionModel, ModelReply } from "./model.ts";
import { CHECKER_SYSTEM, SCOUT_SYSTEM } from "./prompts.ts";

const SCOUT_BATCH = z.object({
  choices: z.array(
    z.object({
      findingId: z.string(),
      candidateId: z.string(),
      reason: z.string(),
      confidence: z.enum(["low", "medium", "high"]),
    }),
  ),
});

/** Checker never sees Scout's choice, so it names its own pick or vetoes; code derives agree or safer. */
const CHECKER_BATCH = z.object({
  verdicts: z.array(
    z.object({
      findingId: z.string(),
      candidateId: z.string(),
      veto: z.boolean(),
      reason: z.string(),
    }),
  ),
});

export type OutcomeState = "proposed" | "vetoed" | "held" | "refused";

export interface DecisionOutcome {
  findingId: string;
  state: OutcomeState;
  candidateId: string | null;
  /** Who picked the final candidate. "code" when only one option was allowed. */
  chosenBy: "code" | "scout" | "checker";
  reason: string;
  refusal: Refusal | null;
  scout: AgentChoice | null;
  checker: AgentChoice | null;
  heldBecause: "model_unavailable" | "invalid_output" | null;
}

export interface DecideResult {
  outcomes: DecisionOutcome[];
  replies: ModelReply[];
}

export interface DecideOptions {
  scoutModel: string;
  checkerModel: string;
}

interface ModelFinding {
  findingId: string;
  kind: Finding["kind"];
  token?: ReturnType<typeof tokenTextForModel>;
  facts: { label: string; value: string; unit: string }[];
  codeNote: string;
  candidates: { candidateId: string; action: Candidate["code"]; params: Record<string, string>; feesHbar: string }[];
}

/** Only the numbers a choice depends on reach the model; IDs, pools and sender lists stay in code. */
const MODEL_PARAMS = new Set(["amountIn", "amountOutMin", "quoteTinybar", "nodeId"]);

export function modelInputFor(finding: Finding): ModelFinding {
  const sorted = [...finding.candidates].sort((a, b) => a.safetyRank - b.safetyRank);
  return {
    findingId: finding.id,
    kind: finding.kind,
    ...(finding.data.kind === "airdrop" ? { token: tokenTextForModel(finding.data.token, finding.verdict === "refused") } : {}),
    facts: finding.inputs.map((i) => ({ label: i.label, value: i.value, unit: i.unit })),
    codeNote: finding.codeReason,
    candidates: sorted.map((c) => ({
      candidateId: c.id,
      action: c.code,
      params: Object.fromEntries(Object.entries(c.params).filter(([key]) => MODEL_PARAMS.has(key))),
      feesHbar: formatHbar(BigInt(c.feeTinybar), "exact"),
    })),
  };
}

function codeChoice(finding: Finding, candidate: Candidate): DecisionOutcome {
  return {
    findingId: finding.id,
    state: "proposed",
    candidateId: candidate.id,
    chosenBy: "code",
    reason: finding.codeReason,
    refusal: null,
    scout: null,
    checker: null,
    heldBecause: null,
  };
}

function held(finding: Finding, because: DecisionOutcome["heldBecause"], scout: AgentChoice | null = null): DecisionOutcome {
  return { findingId: finding.id, state: "held", candidateId: null, chosenBy: "scout", reason: finding.codeReason, refusal: null, scout, checker: null, heldBecause: because };
}

/**
 * Runs Scout, then Checker, over findings where code allowed two or more options (PRD 12.1).
 * Refused findings never reach a model. Findings with a single allowed option are proposed by code.
 */
export async function decide(findings: readonly Finding[], model: DecisionModel, options: DecideOptions): Promise<DecideResult> {
  const outcomes: DecisionOutcome[] = [];
  const judgeable: Finding[] = [];
  for (const finding of findings) {
    if (finding.verdict === "refused" || finding.candidates.length === 0) {
      outcomes.push({ findingId: finding.id, state: "refused", candidateId: null, chosenBy: "code", reason: finding.codeReason, refusal: finding.refusal, scout: null, checker: null, heldBecause: null });
    } else if (finding.candidates.length === 1) {
      const [only] = finding.candidates;
      if (only) outcomes.push(codeChoice(finding, only));
    } else {
      judgeable.push(finding);
    }
  }
  if (judgeable.length === 0) return { outcomes, replies: [] };

  const input = { findings: judgeable.map(modelInputFor) };
  const replies: ModelReply[] = [];
  const scoutReply = await model.decide({ role: "scout", model: options.scoutModel, system: SCOUT_SYSTEM, input, schema: SCOUT_BATCH });
  if (!scoutReply) return { outcomes: [...outcomes, ...judgeable.map((f) => held(f, "model_unavailable"))], replies };
  replies.push(scoutReply);

  const checkerReply = await model.decide({ role: "checker", model: options.checkerModel, system: CHECKER_SYSTEM, input, schema: CHECKER_BATCH });
  if (checkerReply) replies.push(checkerReply);

  const scoutParsed = SCOUT_BATCH.safeParse(scoutReply.output);
  const checkerParsed = checkerReply ? CHECKER_BATCH.safeParse(checkerReply.output) : null;

  for (const finding of judgeable) {
    const facts = modelInputFor(finding);
    const rawScout = scoutParsed.success ? scoutParsed.data.choices.find((c) => c.findingId === finding.id) : undefined;
    const scout = applyScout(finding.candidates, rawScout, { findingId: finding.id });
    if (!scout.ok) {
      outcomes.push(held(finding, "invalid_output"));
      continue;
    }
    const scoutReason = checkReasonNumbers(scout.reason, facts, finding.codeReason);
    const scoutChoice: AgentChoice = {
      agent: "scout",
      model: scoutReply.model,
      candidateId: scout.candidateId,
      reason: scoutReason.reason,
      reasonReplaced: scoutReason.replaced,
      confidence: scout.confidence,
      hcsSequence: null,
    };

    const rawChecker = checkerParsed?.success ? checkerParsed.data.verdicts.find((v) => v.findingId === finding.id) : undefined;
    if (!checkerReply || !rawChecker) {
      outcomes.push(held(finding, checkerReply ? "invalid_output" : "model_unavailable", scoutChoice));
      continue;
    }
    const checker = applyChecker(
      finding.candidates,
      scout.candidateId,
      { findingId: finding.id, verdict: rawChecker.veto ? "veto" : "agree", candidateId: rawChecker.candidateId, reason: rawChecker.reason },
      { findingId: finding.id },
    );
    if (!checker.ok) {
      outcomes.push(held(finding, "invalid_output", scoutChoice));
      continue;
    }
    const checkerReason = checkReasonNumbers(rawChecker.reason, facts, finding.codeReason);
    const checkerChoice: AgentChoice = {
      agent: "checker",
      model: checkerReply.model,
      candidateId: rawChecker.candidateId,
      verdict: checker.verdict,
      reason: checkerReason.reason,
      reasonReplaced: checkerReason.replaced,
      hcsSequence: null,
    };

    if (checker.verdict === "veto") {
      outcomes.push({ findingId: finding.id, state: "vetoed", candidateId: null, chosenBy: "checker", reason: checkerReason.reason, refusal: checker.refusal, scout: scoutChoice, checker: checkerChoice, heldBecause: null });
      continue;
    }
    const moved = checker.verdict === "safer";
    outcomes.push({
      findingId: finding.id,
      state: "proposed",
      candidateId: checker.candidateId,
      chosenBy: moved ? "checker" : "scout",
      reason: moved ? checkerReason.reason : scoutReason.reason,
      refusal: null,
      scout: scoutChoice,
      checker: checkerChoice,
      heldBecause: null,
    });
  }
  return { outcomes, replies };
}
