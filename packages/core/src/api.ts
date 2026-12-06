import type { Decision, Finding, Network, OwnerLimits, RefusalCode, Step } from "./types.ts";

/** Request and response shapes for the Rell API (PRD 17.1). Server and web both import these. */

export type ApiErrorCode =
  | RefusalCode
  | "invalid_account"
  | "invalid_request"
  | "not_found"
  | "not_owner"
  | "unauthorized"
  | "rate_limited"
  | "source_unavailable"
  | "model_unavailable"
  | "conflict"
  | "kill_switch"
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
  /** Exact text the wallet signs with hedera_signMessage. */
  message: string;
  expiresAt: string;
}

export interface AuthVerifyRequest {
  challengeId: string;
  accountId: string;
  /** Base64 signature map returned by hedera_signMessage. */
  signatureMap: string;
  /** Owner accepted that decisions are written to a public topic (PRD 17.3). */
  acceptedPublicTrail: boolean;
}

export interface AuthSession {
  accountId: string;
  network: Network;
  evmAddress: string | null;
  verifiedAt: string;
}

export interface ScanResponse {
  scanId: string;
  decisions: Decision[];
  findings: Finding[];
}

export interface DecisionsResponse {
  decisions: Decision[];
  findings: Finding[];
}

export interface ChoiceRequest {
  candidateId: string;
}

export interface BuiltStep {
  decisionId: string;
  step: Step;
  stepCount: number;
  /** Frozen transaction bytes, base64. The web app verifies them before the wallet sees them. */
  transactionBytes: string;
  /** Seconds since epoch after which the transaction can no longer reach consensus. */
  validUntil: number;
}

export interface SignatureRequest {
  /** Base64 signature map, when the wallet returns one. */
  signatureMap?: string;
  /** Base64 signed transaction, when the wallet signs a Transaction object and returns it. */
  signedTransaction?: string;
}

export interface WalletSubmittedRequest {
  txId: string;
}

export interface StepResult {
  decision: Decision;
  step: Step;
  /** Present when the plan has more steps to sign. */
  next: { ordinal: number; kind: Step["kind"] } | null;
}

export interface HoldingsResponse {
  network: Network;
  /** HBARX cannot be held through Rell in this build (PRD 2.0); always empty on testnet. */
  positions: never[];
  note: string;
}

export interface LimitsResponse {
  limits: OwnerLimits;
  updatedAt: string | null;
  signedMessage: string | null;
}

export interface LimitsChallenge {
  challengeId: string;
  message: string;
  expiresAt: string;
}

export interface LimitsUpdateRequest {
  challengeId: string;
  limits: OwnerLimits;
  signatureMap: string;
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

export interface AuditRow {
  topicId: string;
  sequence: number;
  type: HcsRecordType | "unknown";
  decisionId: string | null;
  agent: string | null;
  payer: string;
  payload: Record<string, unknown> | null;
  consensusAt: string;
  /** Result of the per-record checks from the audit verifier, null when not checked. */
  verified: boolean | null;
  problem: string | null;
}

export interface AuditResponse {
  topicId: string | null;
  network: Network;
  rows: AuditRow[];
  verification: { passed: boolean; checked: number; failures: { sequence: number; problem: string }[] } | null;
}

export interface ActivityRow {
  decisionId: string;
  kind: Finding["kind"];
  action: string | null;
  state: Decision["state"];
  txIds: string[];
  hcsSequences: number[];
  at: string;
}

export interface ActivityResponse {
  rows: ActivityRow[];
}

export interface ProofEntry {
  txId: string;
  kind: string;
  network: Network;
  result: string;
  consensusAt: string;
  byBuilder: boolean;
}

export interface ProofResponse {
  network: Network;
  builderAccounts: string[];
  entries: ProofEntry[];
  totals: { builder: Record<string, number>; others: Record<string, number> };
}

export interface DependencyStatus {
  dependency: string;
  status: "up" | "degraded" | "down";
  latencyMs: number | null;
  detail: string | null;
  checkedAt: string;
}

export interface StatusResponse {
  dependencies: DependencyStatus[];
}

export interface AgentIdentity {
  name: "rell-scout" | "rell-checker";
  accountId: string;
  network: Network;
  uaid: string;
  identityInput: Record<string, unknown>;
  identitySequence: number | null;
}

export interface AgentsResponse {
  topicId: string | null;
  agents: AgentIdentity[];
}

export interface TelegramStatus {
  enabled: boolean;
  linked: boolean;
  linkedAt: string | null;
}
