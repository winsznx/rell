import type { CandidateCode, DecisionState, FindingKind } from "@rell/core";

export const KIND_LABEL: Record<FindingKind, string> = {
  airdrop: "Airdrop",
  idle_hbar: "Spare HBAR",
  native_stake: "Staking",
  allowance: "Approval",
};

export const ACTION_LABEL: Record<CandidateCode, string> = {
  leave: "Leave it",
  claim_swap: "Claim and swap",
  claim_keep: "Claim",
  no_deposit: "Not now",
  deposit: "Deposit",
  revoke: "Revoke",
  keep: "Keep",
  no_change: "Not now",
  native_stake: "Stake",
};

export const STATE_LABEL: Record<DecisionState, string> = {
  found: "Found",
  refused: "Refused",
  weighing: "Weighing",
  vetoed: "Vetoed",
  proposed: "Proposed",
  held: "Held",
  withdrawn: "Withdrawn",
  declined: "Declined",
  building: "Building",
  awaiting_signature: "Waiting for your wallet",
  expired: "Expired",
  rechecking: "Checking again",
  submitted: "Sent",
  unknown: "Not yet confirmed",
  succeeded: "Step done",
  failed: "Failed",
  partial: "Stopped midway",
  done: "Done",
};

function isCandidateCode(value: string): value is CandidateCode {
  return Object.hasOwn(ACTION_LABEL, value);
}

export function actionLabel(action: string | null): string | null {
  if (action === null) return null;
  return isCandidateCode(action) ? ACTION_LABEL[action] : action;
}

function isFindingKind(value: string): value is FindingKind {
  return Object.hasOwn(KIND_LABEL, value);
}

export function kindLabel(value: string): string {
  return isFindingKind(value) ? KIND_LABEL[value] : value;
}
