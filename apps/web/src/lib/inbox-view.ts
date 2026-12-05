import { renderRefusal } from "@rell/core";
import type { Candidate, Decision, DecisionState, DecisionsResponse, Finding, FindingKind, Verdict } from "@rell/core";
import { planOf } from "./approve-view";
import { candidateLabel, toFindingView } from "./finding-view";
import type { FindingView } from "./finding-view";

export type InboxAction =
  | { type: "open"; label: string; href: string }
  | { type: "choose"; label: string; candidateId: string }
  | { type: "decline"; label: string }
  | { type: "rescan"; label: string };

export interface InboxItem {
  id: string;
  decision: Decision;
  finding: Finding;
  view: FindingView;
  group: Verdict;
  actions: InboxAction[];
}

const TERMINAL = new Set<DecisionState>(["done", "failed", "partial"]);
const IN_FLIGHT = new Set<DecisionState>(["building", "awaiting_signature", "rechecking", "submitted", "unknown", "succeeded", "expired"]);
const REFUSED = new Set<DecisionState>(["refused", "vetoed", "withdrawn"]);

/** PRD 9.4 second buttons: leave an airdrop, keep an approval, not now for staking. */
const DECLINE_LABEL: Record<FindingKind, string> = {
  airdrop: "Leave it",
  allowance: "Keep",
  idle_hbar: "Not now",
  native_stake: "Not now",
};

export function approveHref(decisionId: string): string {
  return `/me/approve/${encodeURIComponent(decisionId)}`;
}

function signable(finding: Finding): Candidate[] {
  return finding.candidates.filter((candidate) => planOf(finding, candidate).length > 0).toSorted((a, b) => a.safetyRank - b.safetyRank);
}

function groupOf(decision: Decision, finding: Finding): Verdict {
  if (REFUSED.has(decision.state)) return "refused";
  if (decision.state === "declined") return "leave";
  return finding.verdict;
}

function actionsOf(decision: Decision, finding: Finding): InboxAction[] {
  const chosen = finding.candidates.find((candidate) => candidate.id === decision.candidateId);
  const chosenSignable = chosen !== undefined && planOf(finding, chosen).length > 0;

  if (decision.state === "proposed" && chosen !== undefined && chosenSignable) {
    return [
      { type: "open", label: candidateLabel(finding, chosen), href: approveHref(decision.id) },
      { type: "decline", label: DECLINE_LABEL[finding.kind] },
    ];
  }
  if (decision.state === "held" || decision.state === "vetoed") {
    return signable(finding).map((candidate) => ({ type: "choose", label: candidateLabel(finding, candidate), candidateId: candidate.id }));
  }
  if (decision.state === "withdrawn") return [{ type: "rescan", label: "Check again" }];
  if (IN_FLIGHT.has(decision.state)) return [{ type: "open", label: "Review the plan", href: approveHref(decision.id) }];
  return [];
}

function viewOf(decision: Decision, finding: Finding): FindingView {
  const base = toFindingView(finding);
  const refusalText = decision.refusal === null ? base.refusalText : renderRefusal(decision.refusal);
  return {
    ...base,
    line: refusalText ?? base.line,
    refusalText,
    reason: decision.reason || base.reason,
    note: decision.ownerChoice ? "Your choice" : base.note,
    verdict: groupOf(decision, finding),
    motif: REFUSED.has(decision.state) || decision.state === "declined" ? "left" : base.motif,
  };
}

/** Open decisions for the inbox. Finished ones live in Activity. */
export function inboxItems(response: DecisionsResponse): InboxItem[] {
  const findings = new Map(response.findings.map((finding) => [finding.id, finding]));
  const items: InboxItem[] = [];
  for (const decision of response.decisions) {
    const finding = findings.get(decision.findingId);
    if (finding === undefined || TERMINAL.has(decision.state)) continue;
    items.push({ id: decision.id, decision, finding, view: viewOf(decision, finding), group: groupOf(decision, finding), actions: actionsOf(decision, finding) });
  }
  return items;
}

export function inboxSummary(items: readonly InboxItem[]): string {
  const worth = items.filter((item) => item.group === "do").length;
  return `${worth} worth doing. ${items.length - worth} to leave alone.`;
}

export function isModelDown(response: DecisionsResponse): boolean {
  return response.decisions.some((decision) => decision.state === "held");
}
