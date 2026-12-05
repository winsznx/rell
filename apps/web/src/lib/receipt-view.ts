import { defang } from "@rell/core";
import type { Candidate, Decision, DecisionState, Finding, Network, Step } from "@rell/core";
import type { RunEntry } from "@/components/run-record/run-record";
import { failedText, isSucceeded, lastTxUrl, partialText, planOf, recordOf, sortedSteps, stakeNodeFor, successText } from "./approve-view";
import { candidateLabel, spenderName } from "./finding-view";
import { formatUnits, hbarExact, sumBaseUnits } from "./format";

export type ReceiptVerdict = "done" | "failed" | "partial";

export interface ReceiptRow {
  label: string;
  before: string;
  after: string;
}

export interface ReceiptView {
  verdict: ReceiptVerdict;
  verdictText: string;
  title: string;
  network: Network;
  statusText: string;
  rows: ReceiptRow[];
  fee: string | null;
  record: RunEntry[];
  hashscanUrl: string | null;
  partialActions: boolean;
}

const VERDICT_TEXT: Record<ReceiptVerdict, string> = {
  done: "Done",
  failed: "Failed",
  partial: "Stopped midway",
};

export function isReceiptState(state: DecisionState): boolean {
  return state === "done" || state === "failed" || state === "partial";
}

function verdictOf(state: DecisionState): ReceiptVerdict {
  if (state === "failed") return "failed";
  if (state === "partial") return "partial";
  return "done";
}

function succeeded(steps: Step[], kind: Step["kind"]): Step | undefined {
  return steps.find((step) => step.kind === kind && isSucceeded(step));
}

function airdropRows(finding: Finding, candidate: Candidate, steps: Step[]): ReceiptRow[] {
  if (finding.data.kind !== "airdrop") return [];
  const { token, amount } = finding.data;
  const symbol = defang(token.symbol);
  const shown = `${formatUnits(amount, token.decimals)} ${symbol}`;
  const claimed = succeeded(steps, "claim") !== undefined;
  const swap = succeeded(steps, "swap");
  const approved = succeeded(steps, "approve") !== undefined;

  let after = `${shown} waiting`;
  if (swap !== undefined) {
    after = swap.received !== null && swap.received.unit === "tinybar" ? `Sold for ${hbarExact(swap.received.amount)} HBAR` : "Sold";
  } else if (claimed) {
    after = `${shown} in your account`;
  }
  const rows: ReceiptRow[] = [{ label: `${symbol} airdrop`, before: `${shown} waiting`, after }];
  if (candidate.code === "claim_swap") {
    rows.push({
      label: "SaucerSwap router approval",
      before: "None",
      after: approved && swap === undefined ? `${shown} open` : "None",
    });
  }
  return rows;
}

function revokeRows(finding: Finding, steps: Step[]): ReceiptRow[] {
  if (finding.data.kind !== "allowance") return [];
  const { data } = finding;
  const symbol = data.token === null ? "HBAR" : defang(data.token.symbol);
  const limit = data.unlimited ? "all your" : formatUnits(data.remaining, data.token?.decimals ?? 8);
  const before = `Can take up to ${limit} ${symbol}`;
  return [{ label: spenderName(data.spender), before, after: succeeded(steps, "revoke") !== undefined ? "Closed" : before }];
}

function stakeRows(finding: Finding, candidate: Candidate, steps: Step[]): ReceiptRow[] {
  const { data } = finding;
  const current = data.kind === "native_stake" || data.kind === "idle_hbar" ? data.stakedNodeId : null;
  const before = current === null ? "Not staking" : `Node ${current}`;
  const node = stakeNodeFor(finding, candidate);
  const after = succeeded(steps, "stake") !== undefined && node !== null ? `Node ${node}` : before;
  return [{ label: "Staking", before, after }];
}

function rowsOf(finding: Finding, candidate: Candidate | undefined, steps: Step[]): ReceiptRow[] {
  switch (candidate?.code) {
    case "claim_swap":
    case "claim_keep":
      return airdropRows(finding, candidate, steps);
    case "revoke":
      return revokeRows(finding, steps);
    case "native_stake":
      return stakeRows(finding, candidate, steps);
    default:
      return [];
  }
}

export function toReceiptView(decision: Decision, finding: Finding): ReceiptView {
  const candidate = finding.candidates.find((option) => option.id === decision.candidateId);
  const steps = sortedSteps(decision);
  const verdict = verdictOf(decision.state);
  const charged = steps.flatMap((step) => (step.feeChargedTinybar === null ? [] : [step.feeChargedTinybar]));
  const statusText =
    verdict === "done" ? successText(finding, candidate, steps) : verdict === "failed" ? failedText(steps) : partialText(finding, steps);

  return {
    verdict,
    verdictText: VERDICT_TEXT[verdict],
    title: candidate === undefined ? "Receipt" : candidateLabel(finding, candidate),
    network: finding.network,
    statusText,
    rows: rowsOf(finding, candidate, steps),
    fee: charged.length > 0 ? hbarExact(sumBaseUnits(charged)) : null,
    record: recordOf(planOf(finding, candidate), steps),
    hashscanUrl: lastTxUrl(finding.network, steps),
    partialActions: verdict === "partial",
  };
}
