import { defang, NETWORK_IDS, renderRefusal } from "@rell/core";
import type { Candidate, Decision, DecisionState, Finding, Network, Refusal, Step } from "@rell/core";
import { planFor, stepName } from "@rell/verify";
import type { StepExpectation } from "@rell/verify";
import type { RunEntry, RunTone } from "@/components/run-record/run-record";
import type { StepperItem } from "@/components/stepper/stepper";
import { formatTimeUtc, formatUnits, hbarAbout, hbarExact, hbarFloor, sumBaseUnits } from "./format";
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
  preview: boolean;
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

export function isSucceeded(step: Step): boolean {
  return step.state === "succeeded" || step.state === "done";
}

/** Ordinals are zero-based and a retried ordinal can appear twice; order by ordinal, then by first state time. */
export function sortedSteps(decision: Decision): Step[] {
  const firstAt = (step: Step): string => Object.values(step.stateAt).toSorted()[0] ?? "";
  return decision.steps.toSorted((a, b) => a.ordinal - b.ordinal || firstAt(a).localeCompare(firstAt(b)));
}

/** The plan comes from @rell/verify so the stepper matches what the verifier will accept. */
export function planOf(finding: Finding, candidate: Candidate | undefined): StepExpectation[] {
  if (candidate === undefined) return [];
  try {
    return planFor(finding, candidate);
  } catch (cause) {
    console.error("No plan for candidate", candidate.code, cause);
    return [];
  }
}

function plainReason(errorCode: string | null): string {
  return errorCode === null ? "no reason given" : errorCode.toLowerCase().replaceAll("_", " ");
}

function sheetStateOf(state: DecisionState, refusal: Refusal | null, steps: Step[]): SheetState {
  switch (state) {
    case "proposed":
      return "ready";
    case "refused":
      return refusal?.code === "over_limit" ? "over_limit" : "refused";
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

function tokenAmount(finding: Finding, amount: string): string {
  if (finding.data.kind !== "airdrop") return amount;
  const { token } = finding.data;
  return `${formatUnits(amount, token.decimals)} ${defang(token.symbol)}`;
}

function tradeOf(finding: Finding, candidate: Candidate | undefined, steps: Step[]): ApproveView["trade"] {
  if (candidate?.code !== "claim_swap" || finding.data.kind !== "airdrop") return null;
  const amountIn = candidate.params["amountIn"] ?? finding.data.amount;
  const minOut = steps.find((step) => step.kind === "swap")?.minOut ?? candidate.params["amountOutMin"] ?? null;
  return {
    give: tokenAmount(finding, amountIn),
    getAtLeast: minOut === null ? "Set when built" : `${hbarFloor(minOut)} HBAR`,
  };
}

function contractOf(finding: Finding, candidate: Candidate | undefined): ApproveView["contract"] {
  if (candidate?.code === "claim_swap") return { name: "SaucerSwap router", id: NETWORK_IDS[finding.network].routerV1 };
  if (candidate?.code === "revoke" && finding.data.kind === "allowance") {
    return { name: spenderName(finding.data.spender), id: finding.data.spender.accountId };
  }
  return null;
}

export function stakeNodeFor(finding: Finding, candidate: Candidate | undefined): string | null {
  const fromParams = candidate?.params["nodeId"];
  if (fromParams !== undefined) return fromParams;
  const { data } = finding;
  const node = data.kind === "native_stake" || data.kind === "idle_hbar" ? data.proposedNodeId : null;
  return node === null ? null : String(node);
}

export function successText(finding: Finding, candidate: Candidate | undefined, steps: Step[]): string {
  const { data } = finding;
  if (candidate?.code === "claim_swap") {
    const received = steps.findLast((step) => step.kind === "swap")?.received ?? null;
    if (received !== null && received.unit === "tinybar") return `Done. ${hbarExact(received.amount)} HBAR received.`;
  }
  if (candidate?.code === "revoke" && data.kind === "allowance") {
    const symbol = data.token === null ? "HBAR" : defang(data.token.symbol);
    return `Closed. ${spenderName(data.spender)} can't take your ${symbol}.`;
  }
  if (candidate?.code === "native_stake") {
    const node = stakeNodeFor(finding, candidate);
    if (node !== null) return `Staking to node ${node}. Rewards start after a full day.`;
  }
  if (candidate?.code === "claim_keep" && data.kind === "airdrop") {
    return `Claimed ${tokenAmount(finding, data.amount)}.`;
  }
  return "Done.";
}

export function failedText(steps: Step[]): string {
  const failed = steps.find((step) => step.state === "failed");
  const reason = plainReason(failed?.errorCode ?? null);
  const fee = failed?.feeChargedTinybar ?? null;
  return fee === null
    ? `Hedera rejected it: ${reason}. Nothing else moved.`
    : `Hedera rejected it: ${reason}. Fee ${hbarExact(fee)} HBAR. Nothing else moved.`;
}

export function partialText(finding: Finding, steps: Step[]): string {
  const failedOrdinal = steps.find((step) => step.state === "failed")?.ordinal ?? 0;
  const claimed = steps.some((step) => step.kind === "claim" && isSucceeded(step));
  const approved = steps.some((step) => step.kind === "approve" && isSucceeded(step));
  const holding = claimed && finding.data.kind === "airdrop" ? tokenAmount(finding, finding.data.amount) : "nothing new";
  const open = approved ? "SaucerSwap router approval" : "none";
  return `Step ${failedOrdinal + 1} failed. You hold ${holding}. Still open: ${open}.`;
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
      return { text: successText(finding, candidate, steps), tone: "done" };
    case "failed":
      return { text: failedText(steps), tone: "problem" };
    case "partial":
      return { text: partialText(finding, steps), tone: "problem" };
    default:
      return null;
  }
}

function stepperOf(plan: StepExpectation[], steps: Step[]): { items: StepperItem[]; currentIndex: number } {
  const items = plan.map((expectation, index) => {
    const step = steps.findLast((entry) => entry.ordinal === index);
    return { id: step?.id ?? `${expectation.kind}-${index}`, name: stepName(expectation), done: step !== undefined && isSucceeded(step) };
  });
  const current = items.findIndex((item) => !item.done);
  return { items, currentIndex: current === -1 ? items.length - 1 : current };
}

function runToneOf(state: DecisionState): RunTone {
  if (state === "succeeded" || state === "done") return "done";
  if (state === "failed" || state === "refused" || state === "expired" || state === "declined") return "failed";
  if (STEP_RESULT[state] !== undefined) return "current";
  return "idle";
}

export function recordOf(plan: StepExpectation[], steps: Step[]): RunEntry[] {
  return steps
    .filter((step) => STEP_RESULT[step.state] !== undefined)
    .map((step) => {
      const expectation = plan[step.ordinal];
      const at = step.stateAt[step.state];
      return {
        id: step.id,
        label: `Step ${step.ordinal + 1}: ${expectation === undefined ? step.kind : stepName(expectation)}`,
        result: STEP_RESULT[step.state] ?? "",
        time: at === undefined ? null : formatTimeUtc(at),
        tone: runToneOf(step.state),
      };
    });
}

function signingNoteOf(steps: Step[]): string | null {
  const path = steps.find((step) => step.signingPath !== null)?.signingPath ?? null;
  if (path === "sign_then_submit") return "Rell checks the signed transaction before it sends.";
  if (path === "wallet_executes") return "Your wallet sends it. Rell can't check it after you sign.";
  return null;
}

export function lastTxUrl(network: Network, steps: Step[]): string | null {
  const txId = steps.findLast((step) => step.txId !== null)?.txId ?? null;
  return txId === null ? null : hashscanTransactionUrl(network, txId);
}

interface ViewInput {
  finding: Finding;
  candidate: Candidate | undefined;
  steps: Step[];
  state: SheetState;
  refusal: Refusal | null;
  preview: boolean;
}

function buildView({ finding, candidate, steps, state, refusal, preview }: ViewInput): ApproveView {
  const plan = planOf(finding, candidate);
  const stepper = stepperOf(plan, steps);
  const trade = tradeOf(finding, candidate, steps);
  const findingView = toFindingView(finding);
  const charged = steps.flatMap((step) => (step.feeChargedTinybar === null ? [] : [step.feeChargedTinybar]));

  return {
    state,
    preview,
    title: candidate === undefined ? findingView.title : candidateLabel(finding, candidate),
    network: finding.network,
    readOnly: finding.network === "mainnet",
    trade,
    summary: trade === null ? findingView.line : null,
    fee: candidate === undefined ? null : hbarAbout(charged.length > 0 && state === "success" ? sumBaseUnits(charged) : candidate.feeTinybar),
    contract: contractOf(finding, candidate),
    withinLimits: state !== "over_limit",
    steps: stepper.items,
    currentIndex: stepper.currentIndex,
    status: statusOf(state, finding, candidate, steps),
    refusalText: (state === "refused" || state === "over_limit") && refusal !== null ? renderRefusal(refusal) : null,
    signingNote: signingNoteOf(steps),
    record: recordOf(plan, steps),
    hashscanUrl: state === "success" ? lastTxUrl(finding.network, steps) : null,
    partialActions: state === "partial",
  };
}

export function toApproveView(decision: Decision, finding: Finding): ApproveView {
  const steps = sortedSteps(decision);
  const refusal = decision.refusal ?? finding.refusal;
  return buildView({
    finding,
    candidate: finding.candidates.find((option) => option.id === decision.candidateId),
    steps,
    state: sheetStateOf(decision.state, refusal, steps),
    refusal,
    preview: false,
  });
}

/** What the owner would sign for a candidate, before any decision exists. Never signable. */
export function toApprovePreview(finding: Finding, candidate: Candidate): ApproveView {
  return buildView({ finding, candidate, steps: [], state: "ready", refusal: null, preview: true });
}

export interface Overlay {
  state: SheetState;
  refusalText?: string;
  note?: string;
}

const OVERLAY_STATUS: Partial<Record<SheetState, SheetStatus>> = {
  building: { text: CHECKING, tone: "progress" },
  rechecking: { text: CHECKING, tone: "progress" },
  waiting: { text: "Waiting for your wallet", tone: "progress" },
  sending: { text: "Sending to Hedera", tone: "progress" },
  unknown: { text: "Sent, not yet confirmed. Rell won't send it twice.", tone: "progress" },
  declined: { text: "Declined. Nothing sent.", tone: "neutral" },
  timeout: { text: "Your wallet didn't answer. That transaction expired.", tone: "problem" },
};

/** What the browser is doing right now, laid over the last state the server reported. */
export function withOverlay(view: ApproveView, overlay: Overlay | null): ApproveView {
  if (overlay === null) return view;
  return {
    ...view,
    state: overlay.state,
    status: OVERLAY_STATUS[overlay.state] ?? null,
    refusalText: overlay.refusalText ?? null,
    signingNote: overlay.note ?? view.signingNote,
    hashscanUrl: null,
    partialActions: false,
  };
}
