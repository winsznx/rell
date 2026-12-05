import type { CheckResult, Decision, Network, OwnerLimits, Step } from "@rell/core";
import type {
  AgentIdentity,
  ApiErrorBody,
  ApiErrorCode,
  AuditRecord,
  AuthChallenge,
  AuthChallengeRequest,
  AuthSession,
  AuthVerifyRequest,
  BuiltStep,
  ChoiceRequest,
  DecisionsResponse,
  DependencyStatus,
  HoldingsExitRequest,
  LimitsUpdateRequest,
  ScanStarted,
  SignatureRequest,
  TelegramLink,
  WalletSubmittedRequest,
} from "./api-types";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export type ApiFailure = ApiErrorCode | "unreachable" | "bad_response";

export class ApiError extends Error {
  readonly code: ApiFailure;
  readonly status: number | null;
  readonly requestId: string | null;

  constructor(code: ApiFailure, message: string, status: number | null, requestId: string | null) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
  signal?: AbortSignal;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = value.error;
  return typeof error === "object" && error !== null && "code" in error && typeof error.code === "string";
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? "GET",
    credentials: "include",
    headers: options.body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
    cache: "no-store",
  };
  if (options.body !== undefined) init.body = JSON.stringify(options.body);
  if (options.signal !== undefined) init.signal = options.signal;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiError("unreachable", `Rell API at ${API_BASE_URL} did not answer`, null, null);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isApiErrorBody(payload)) {
      const { code, message, requestId } = payload.error;
      throw new ApiError(code, message, response.status, requestId);
    }
    throw new ApiError("bad_response", `Rell API answered ${response.status}`, response.status, null);
  }
  if (payload === null) throw new ApiError("bad_response", "Rell API sent no JSON body", response.status, null);
  return payload as T;
}

const segment = encodeURIComponent;

export function getCheck(accountId: string, network: Network, signal?: AbortSignal): Promise<CheckResult> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<CheckResult>(`/api/check/${segment(accountId)}?network=${network}`, options);
}

export function createAuthChallenge(body: AuthChallengeRequest): Promise<AuthChallenge> {
  return request<AuthChallenge>("/api/auth/challenge", { method: "POST", body });
}

export function verifyAuth(body: AuthVerifyRequest): Promise<AuthSession> {
  return request<AuthSession>("/api/auth/verify", { method: "POST", body });
}

export function startScan(): Promise<ScanStarted> {
  return request<ScanStarted>("/api/scans", { method: "POST", body: {} });
}

export function listDecisions(signal?: AbortSignal): Promise<DecisionsResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<DecisionsResponse>("/api/decisions", options);
}

export function chooseCandidate(decisionId: string, body: ChoiceRequest): Promise<Decision> {
  return request<Decision>(`/api/decisions/${segment(decisionId)}/choice`, { method: "POST", body });
}

export function buildNextStep(decisionId: string): Promise<BuiltStep> {
  return request<BuiltStep>(`/api/decisions/${segment(decisionId)}/steps/next`, { method: "POST", body: {} });
}

export function submitSignature(stepId: string, body: SignatureRequest): Promise<Step> {
  return request<Step>(`/api/steps/${segment(stepId)}/signature`, { method: "POST", body });
}

export function recordWalletSubmitted(stepId: string, body: WalletSubmittedRequest): Promise<Step> {
  return request<Step>(`/api/steps/${segment(stepId)}/wallet-submitted`, { method: "POST", body });
}

export function declineDecision(decisionId: string): Promise<Decision> {
  return request<Decision>(`/api/decisions/${segment(decisionId)}/decline`, { method: "POST", body: {} });
}

/** Holdings and proof bodies are not specified yet; callers must narrow them. */
export function getHoldings(): Promise<unknown> {
  return request<unknown>("/api/holdings");
}

export function requestHoldingsExit(body: HoldingsExitRequest): Promise<unknown> {
  return request<unknown>("/api/holdings/exit", { method: "POST", body });
}

export function getLimits(): Promise<OwnerLimits> {
  return request<OwnerLimits>("/api/limits");
}

export function putLimits(body: LimitsUpdateRequest): Promise<OwnerLimits> {
  return request<OwnerLimits>("/api/limits", { method: "PUT", body });
}

export function createTelegramLink(): Promise<TelegramLink> {
  return request<TelegramLink>("/api/telegram/link", { method: "POST", body: {} });
}

export function getAudit(): Promise<AuditRecord[]> {
  return request<AuditRecord[]>("/api/audit");
}

export function getProof(): Promise<unknown> {
  return request<unknown>("/api/proof");
}

export function getStatus(): Promise<DependencyStatus[]> {
  return request<DependencyStatus[]>("/api/status");
}

export function getHealth(): Promise<unknown> {
  return request<unknown>("/healthz");
}

export function getAgents(): Promise<AgentIdentity[]> {
  return request<AgentIdentity[]>("/api/agents");
}
