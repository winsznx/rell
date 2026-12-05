/**
 * Shared domain types. Every amount is an integer string in base units
 * (tinybar for HBAR, smallest unit for tokens) so values survive JSON intact.
 */

export type Network = "testnet" | "mainnet";

export type FindingKind = "airdrop" | "idle_hbar" | "allowance" | "native_stake";

export type Verdict = "do" | "leave" | "refused";

export type RefusalCode =
  | "lure"
  | "impersonation"
  | "unknown_token"
  | "thin_pool"
  | "price_impact"
  | "slippage"
  | "price_disagreement"
  | "fees_exceed_value"
  | "over_limit"
  | "custom_fee_token"
  | "paused"
  | "sender_gone"
  | "checker_veto"
  | "tx_mismatch"
  | "stale"
  | "key_type";

export type CandidateCode =
  | "leave"
  | "claim_swap"
  | "claim_keep"
  | "no_deposit"
  | "deposit"
  | "revoke"
  | "keep"
  | "no_change"
  | "native_stake";

export type SourceName =
  | "mirror_node"
  | "saucerswap_api"
  | "saucerswap_router"
  | "stader_contract"
  | "geckoterminal"
  | "fee_table"
  | "owner_limits"
  | "x402_price";

/** One input behind a decision, shown in the inspector's Numbers block. */
export interface SourcedValue {
  label: string;
  value: string;
  unit: string;
  source: SourceName;
  network: Network;
  readAt: string;
}

export interface Refusal {
  code: RefusalCode;
  params: Record<string, string>;
}

export interface Candidate {
  id: string;
  code: CandidateCode;
  /** Code-computed parameters, for example the deposit amount or the swap minimum. */
  params: Record<string, string>;
  /** Estimated fees in tinybar for every step in the plan. */
  feeTinybar: string;
  /** Safety rank within its finding kind, 0 is safest (section 12.1). */
  safetyRank: number;
}

export interface TokenFacts {
  tokenId: string;
  /** Plain text, lookalikes folded for display safety. Never rendered as a link. */
  name: string;
  symbol: string;
  memo: string;
  decimals: number;
  reviewed: boolean;
  deleted: boolean;
  paused: boolean;
  hasCustomFees: boolean;
  keys: { admin: boolean; supply: boolean; freeze: boolean; wipe: boolean; pause: boolean; kyc: boolean };
}

export interface PoolFacts {
  poolId: string;
  reserveHbarTinybar: string;
  reserveToken: string;
}

export interface AirdropData {
  kind: "airdrop";
  token: TokenFacts;
  amount: string;
  senders: { accountId: string; amount: string; senderHolds: boolean | null }[];
  serialNumbers: number[];
  isNft: boolean;
  pool: PoolFacts | null;
  /** Router quote for selling the whole amount, tinybar. */
  quoteTinybar: string | null;
  priceImpactBps: number | null;
  secondPriceDiffBps: number | null;
}

export interface IdleHbarData {
  kind: "idle_hbar";
  balanceTinybar: string;
  reserveTinybar: string;
  idleTinybar: string;
  largestOutflow30dTinybar: string;
  stakedNodeId: number | null;
  declineReward: boolean;
  nativeRatePct: string;
  proposedNodeId: number | null;
  /** HBARX comparison, always a labelled mainnet reading in this build. */
  hbarx: { network: "mainnet"; ratePct: string; exchangeRate: string; readAt: string } | null;
  belowMinimum: boolean;
}

export interface NativeStakeData {
  kind: "native_stake";
  stakedNodeId: number | null;
  reason: "not_staking" | "node_declines_rewards" | "node_unlisted";
  /** Null when no node qualifies under AC7.2, for example every node at its stake limit. */
  proposedNodeId: number | null;
  nativeRatePct: string;
}

export interface AllowanceData {
  kind: "allowance";
  allowanceType: "hbar" | "token" | "nft_all";
  spender: { accountId: string; name: "saucerswap_router" | "stader" | "whbar_contract" | "deprecated_router" | "known" | "unknown"; label: string };
  token: { tokenId: string; symbol: string; decimals: number } | null;
  remaining: string;
  unlimited: boolean;
  reachableTinybar: string | null;
  lastUseDaysAgo: number | null;
}

export type FindingData = AirdropData | IdleHbarData | NativeStakeData | AllowanceData;

export interface Finding {
  id: string;
  accountId: string;
  network: Network;
  kind: FindingKind;
  fingerprint: string;
  verdict: Verdict;
  refusal: Refusal | null;
  /** Allowed options after hard rules. Empty when refused. */
  candidates: Candidate[];
  /** Short reason chosen by code when no model is involved. */
  codeReason: string;
  inputs: SourcedValue[];
  risk: string[];
  data: FindingData;
}

export type SourceState = "ok" | "down";

export interface CheckResult {
  accountId: string;
  network: Network;
  checkedAt: string;
  exists: boolean;
  keyType: "ED25519" | "ECDSA_SECP256K1" | "KEY_LIST" | "THRESHOLD" | "NONE" | null;
  evmAddress: string | null;
  balanceTinybar: string | null;
  maxAutoAssociations: number | null;
  stakedNodeId: number | null;
  declineReward: boolean | null;
  findings: Finding[];
  sources: Record<"account" | "airdrops" | "allowances" | "tokens" | "pools" | "quotes" | "staking", SourceState>;
  /** True when the network is mainnet: findings can be read, never signed. */
  readOnly: boolean;
}

export interface OwnerLimits {
  perActionTinybar: string;
  perDayTinybar: string;
  reserveFloorTinybar: string;
  maxImpactBps: number;
  slippageBps: number;
}

export const DEFAULT_LIMITS: OwnerLimits = {
  perActionTinybar: "100000000000",
  perDayTinybar: "200000000000",
  reserveFloorTinybar: "10000000000",
  maxImpactBps: 150,
  slippageBps: 100,
};

export type DecisionState =
  | "found"
  | "refused"
  | "weighing"
  | "vetoed"
  | "proposed"
  | "held"
  | "withdrawn"
  | "declined"
  | "building"
  | "awaiting_signature"
  | "expired"
  | "rechecking"
  | "submitted"
  | "unknown"
  | "succeeded"
  | "failed"
  | "partial"
  | "done";

export interface AgentChoice {
  agent: "scout" | "checker";
  model: string;
  candidateId: string | null;
  verdict?: "agree" | "veto" | "safer";
  reason: string;
  reasonReplaced: boolean;
  confidence?: "low" | "medium" | "high";
  hcsSequence: number | null;
}

export type StepKind = "claim" | "associate" | "approve" | "swap" | "revoke" | "stake";

export interface Step {
  id: string;
  ordinal: number;
  kind: StepKind;
  state: DecisionState;
  txId: string | null;
  minOut: string | null;
  feeChargedTinybar: string | null;
  signingPath: "sign_then_submit" | "wallet_executes" | null;
  errorCode: string | null;
  /** Amount that arrived in the owner's account, read from the mirror node record. */
  received: { amount: string; unit: "tinybar" | "token"; tokenId: string | null; decimals: number } | null;
  /** When the step entered each state it passed through, ISO time. */
  stateAt: Partial<Record<DecisionState, string>>;
}

export interface Decision {
  id: string;
  findingId: string;
  candidateId: string | null;
  ownerChoice: boolean;
  scout: AgentChoice | null;
  checker: AgentChoice | null;
  reason: string;
  state: DecisionState;
  refusal: Refusal | null;
  steps: Step[];
  createdAt: string;
  expiresAt: string;
  proposedHcsSequence: number | null;
}
