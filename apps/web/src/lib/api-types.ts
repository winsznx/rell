import type { Decision, Finding, Network, OwnerLimits, RefusalCode, Step } from "@rell/core";

/*
 * Response shapes for PRD 17.1 routes that @rell/core does not export yet.
 * They follow the PRD tables and should move into core once the server fixes them.
 */

export type ApiErrorCode =
  | RefusalCode
  | "invalid_account"
  | "not_found"
  | "not_owner"
  | "rate_limited"
  | "source_unavailable"
  | "model_unavailable"
  | "conflict"
  | "internal";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; requestId: string };
}

export interface AuthChallengeRequest {
  accountId: string;
  network: Network;
}

export interface AuthChallenge {
  challengeId: string;
  message: string;
  expiresAt: string;
}

export interface AuthVerifyRequest {
  challengeId: string;
  accountId: string;
  signature: string;
}

export interface AuthSession {
  accountId: string;
  network: Network;
  verifiedAt: string;
}

export interface ScanStarted {
  scanId: string;
}

export interface DecisionsResponse {
  decisions: Decision[];
  findings: Finding[];
}

export interface ChoiceRequest {
  candidateId: string;
}

export interface BuiltStep {
  step: Step;
  /** Frozen transaction body, base64. The web app decodes it before the wallet sees it. */
  transactionBytes: string;
}

export interface SignatureRequest {
  signatureMap: string;
}

export interface WalletSubmittedRequest {
  txId: string;
}

export interface HoldingsExitRequest {
  route: "sell" | "unstake";
  amount: string;
}

export interface LimitsUpdateRequest {
  limits: OwnerLimits;
  signedMessage: string;
  signature: string;
}

export interface TelegramLink {
  url: string;
  expiresAt: string;
}

export type HcsRecordType =
  | "identity"
  | "limits"
  | "proposed"
  | "refused"
  | "vetoed"
  | "withdrawn"
  | "approved"
  | "declined"
  | "submitted"
  | "executed"
  | "failed"
  | "expired"
  | "paid_data";

export interface AuditRecord {
  topicId: string;
  sequence: number;
  type: HcsRecordType;
  decisionId: string | null;
  agent: string | null;
  payload: Record<string, unknown>;
  consensusAt: string;
  verified: boolean;
}

export interface DependencyStatus {
  dependency: string;
  status: "up" | "degraded" | "down";
  latencyMs: number | null;
  checkedAt: string;
}

export interface AgentIdentity {
  name: "rell-scout" | "rell-checker";
  accountId: string;
  uaid: string;
  identitySequence: number | null;
}
