import { defang, renderRefusal } from "@rell/core";
import type { Candidate, Decision, DecisionState, Finding, Network, Step, StepKind } from "@rell/core";
import type { RunEntry, RunTone } from "@/components/run-record/run-record";
import type { StepperItem } from "@/components/stepper/stepper";
import { formatUnits, hbarAbout, hbarExact } from "./format";
import { candidateLabel, spenderName, toFindingView } from "./finding-view";
import { hashscanTransactionUrl } from "./hashscan";

export type SheetState =
  | "ready"
  | "over_limit"
  | "building"
  | "waiting"
  | "declined"
  | "timeout"
  | "rechecking"
  | "refused"
  | "sending"
  | "unknown"
  | "success"
  | "failed"
  | "partial"
  | "unavailable";

export interface SheetStatus {
  text: string;
  tone: "progress" | "problem" | "done" | "neutral";
}

export interface ApproveView {
  state: SheetState;
  title: string;
  network: Network;
  readOnly: boolean;
  trade: { give: string; getAtLeast: string } | null;
  summary: string | null;
  fee: string | null;
  contract: { name: string; id: string | null } | null;
  withinLimits: boolean;
  steps: StepperItem[];
  currentIndex: number;
  status: SheetStatus | null;
  refusalText: string | null;
  signingNote: string | null;
  record: RunEntry[];
  hashscanUrl: string | null;
  partialActions: boolean;
}

const STEP_NAME: Record<StepKind, string> = {
  claim: "Claim",
  associate: "Associate token",
  approve: "Approve exact amount",
  swap: "Swap",
  revoke: "Revoke",
  stake: "Set staking node",
};

const PLAN_KINDS: Partial<Record<Candidate["code"], StepKind[]>> = {
  claim_swap: ["claim", "approve", "swap"],
  claim_keep: ["claim"],
  revoke: ["revoke"],
  native_stake: ["stake"],
};

const CHECKING = "Checking price and limits again";

const STEP_RESULT: Partial<Record<DecisionState, string>> = {
  building: CHECKING,
  awaiting_signature: "Waiting for your wallet",
  rechecking: CHECKING,
  submitted: "Sending to Hedera",
  unknown: "Sent, not yet confirmed. Rell won't send it twice.",
  succeeded: "Done",
  done: "Done",
  failed: "Failed",
  declined: "Declined. Nothing sent.",
  expired: "Your wallet didn't answer. That transaction expired.",
  refused: "Refused",
};

function isSucceeded(step: Step): boolean {
  return step.state === "succeeded" || step.state === "done";
}

function plainReason(errorCode: string | null): string {
  return errorCode === null ? "no reason given" : errorCode.toLowerCase().replaceAll("_", " ");
}

function sortedSteps(decision: Decision): Step[] {
  return decision.steps.toSorted((a, b) => a.ordinal - b.ordinal);
}

function sheetStateOf(decision: Decision, steps: Step[]): SheetState {
  switch (decision.state) {
    case "proposed":
      return "ready";
    case "refused":
      return decision.refusal?.code === "over_limit" ? "over_limit" : "refused";
    case "building":
      return "building";
    case "awaiting_signature":
      return "waiting";
    case "declined":
      return "declined";
    case "expired":
      return "timeout";
    case "rechecking":
      return "rechecking";
    case "submitted":
      return "sending";
    case "unknown":
      return "unknown";
    case "succeeded":
      return steps.length > 0 && steps.every(isSucceeded) ? "success" : "ready";
    case "done":
      return "success";
    case "failed":
      return "failed";
    case "partial":
      return "partial";
    default:
      return "unavailable";
  }
}

function tradeOf(finding: Finding, candidate: Candidate | undefined, steps: Step[]): ApproveView["trade"] {
  if (candidate?.code !== "claim_swap" || finding.data.kind !== "airdrop") return null;
  const { token, amount } = finding.data;
  const minOut = steps.find((step) => step.kind === "swap")?.minOut ?? null;
  return {
    give: `${formatUnits(amount, token.decimals)} ${defang(token.symbol)}`,
    getAtLeast: minOut === null ? "Set when built" : `${hbarExact(minOut)} HBAR`,
  };
}

function contractOf(finding: Finding, candidate: Candidate | undefined): ApproveView["contract"] {
  if (candidate?.code === "claim_swap") return { name: "SaucerSwap router", id: candidate.params["routerId"] ?? null };
  if (candidate?.code === "revoke" && finding.data.kind === "allowance") {
    return { name: spenderName(finding.data.spender), id: finding.data.spender.accountId };
  }
  return null;
}

function successText(finding: Finding, candidate: Candidate | undefined): string {
  const { data } = finding;
  if (candidate?.code === "revoke" && data.kind === "allowance") {
    const symbol = data.token === null ? "HBAR" : defang(data.token.symbol);
    return `Closed. ${spenderName(data.spender)} can't take your ${symbol}.`;
  }
  if (candidate?.code === "native_stake") {
    const node = data.kind === "native_stake" || data.kind === "idle_hbar" ? data.proposedNodeId : null;
    if (node !== null) return `Staking to node ${node}. Rewards start after a full day.`;
  }
  if (candidate?.code === "claim_keep" && data.kind === "airdrop") {
    return `Claimed ${formatUnits(data.amount, data.token.decimals)} ${defang(data.token.symbol)}.`;
  }
  return "Done.";
}

function partialText(finding: Finding, steps: Step[]): string {
  const failedIndex = steps.findIndex((step) => step.state === "failed");
  const claimed = steps.some((step) => step.kind === "claim" && isSucceeded(step));
  const approved = steps.some((step) => step.kind === "approve" && isSucceeded(step));
  const holding =
    claimed && finding.data.kind === "airdrop"
      ? `${formatUnits(finding.data.amount, finding.data.token.decimals)} ${defang(finding.data.token.symbol)}`
      : "nothing new";
  const open = approved ? "SaucerSwap router approval" : "none";
  return `Step ${failedIndex + 1} failed. You hold ${holding}. Still open: ${open}.`;
}

function statusOf(state: SheetState, finding: Finding, candidate: Candidate | undefined, steps: Step[]): SheetStatus | null {
  switch (state) {
    case "building":
    case "rechecking":
      return { text: CHECKING, tone: "progress" };
    case "waiting":
      return { text: "Waiting for your wallet", tone: "progress" };
    case "sending":
      return { text: "Sending to Hedera", tone: "progress" };
    case "unknown":
      return { text: "Sent, not yet confirmed. Rell won't send it twice.", tone: "progress" };
    case "declined":
      return { text: "Declined. Nothing sent.", tone: "neutral" };
    case "timeout":
      return { text: "Your wallet didn't answer. That transaction expired.", tone: "problem" };
    case "success":
      return { text: successText(finding, candidate), tone: "done" };
    case "failed": {
      const failed = steps.find((step) => step.state === "failed");
      const reason = plainReason(failed?.errorCode ?? null);
      const fee = failed?.feeChargedTinybar ?? null;
      const text =
        fee === null
          ? `Hedera rejected it: ${reason}. Nothing else moved.`
          : `Hedera rejected it: ${reason}. Fee ${hbarExact(fee)} HBAR. Nothing else moved.`;
      return { text, tone: "problem" };
    }
    case "partial":
      return { text: partialText(finding, steps), tone: "problem" };
    default:
      return null;
  }
}

function stepperOf(candidate: Candidate | undefined, steps: Step[]): { items: StepperItem[]; currentIndex: number } {
  if (steps.length > 0) {
    const items = steps.map((step) => ({ id: step.id, name: STEP_NAME[step.kind], done: isSucceeded(step) }));
    const current = steps.findIndex((step) => !isSucceeded(step));
    return { items, currentIndex: current === -1 ? steps.length - 1 : current };
  }
  const kinds = candidate === undefined ? [] : (PLAN_KINDS[candidate.code] ?? []);
  return { items: kinds.map((kind) => ({ id: kind, name: STEP_NAME[kind], done: false })), currentIndex: 0 };
}

function runToneOf(state: DecisionState): RunTone {
  if (state === "succeeded" || state === "done") return "done";
  if (state === "failed" || state === "refused" || state === "expired" || state === "declined") return "failed";
  if (STEP_RESULT[state] !== undefined) return "current";
  return "idle";
}

function recordOf(steps: Step[]): RunEntry[] {
  return steps
    .filter((step) => STEP_RESULT[step.state] !== undefined)
    .map((step) => ({
      id: step.id,
      label: `Step ${step.ordinal}: ${STEP_NAME[step.kind]}`,
      result: STEP_RESULT[step.state] ?? "",
      time: null,
      tone: runToneOf(step.state),
    }));
}

function signingNoteOf(steps: Step[]): string | null {
  const path = steps.find((step) => step.signingPath !== null)?.signingPath ?? null;
  if (path === "sign_then_submit") return "Rell checks the signed transaction before it sends.";
  if (path === "wallet_executes") return "Your wallet sends it. Rell can't check it after you sign.";
  return null;
}

export function toApproveView(decision: Decision, finding: Finding): ApproveView {
  const candidate = finding.candidates.find((option) => option.id === decision.candidateId);
  const steps = sortedSteps(decision);
  const state = sheetStateOf(decision, steps);
  const stepper = stepperOf(candidate, steps);
  const lastTx = steps.findLast((step) => step.txId !== null)?.txId ?? null;
  const trade = tradeOf(finding, candidate, steps);
  const refusal = decision.refusal ?? finding.refusal;

  return {
    state,
    title: candidate === undefined ? toFindingView(finding).title : candidateLabel(finding, candidate),
    network: finding.network,
    readOnly: finding.network === "mainnet",
    trade,
    summary: trade === null ? toFindingView(finding).line : null,
    fee: candidate === undefined ? null : hbarAbout(candidate.feeTinybar),
    contract: contractOf(finding, candidate),
    withinLimits: state !== "over_limit",
    steps: stepper.items,
    currentIndex: stepper.currentIndex,
    status: statusOf(state, finding, candidate, steps),
    refusalText: (state === "refused" || state === "over_limit") && refusal !== null ? renderRefusal(refusal) : null,
    signingNote: signingNoteOf(steps),
    record: recordOf(steps),
    hashscanUrl: state === "success" && lastTx !== null ? hashscanTransactionUrl(finding.network, lastTx) : null,
    partialActions: state === "partial",
  };
}
