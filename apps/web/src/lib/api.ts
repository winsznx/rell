import type {
  ActivityResponse,
  AgentsResponse,
  ApiErrorBody,
  ApiErrorCode,
  AuditResponse,
  AuthChallenge,
  AuthChallengeRequest,
  AuthSession,
  AuthVerifyRequest,
  BuiltStep,
  CheckResult,
  ChoiceRequest,
  Decision,
  DecisionsResponse,
  HoldingsResponse,
  LimitsChallenge,
  LimitsResponse,
  OwnerLimits,
  LimitsUpdateRequest,
  Network,
  ProofResponse,
  ScanResponse,
  SignatureRequest,
  StatusResponse,
  Step,
  StepResult,
  TelegramLink,
  WalletSubmittedRequest,
  TelegramStatus,
} from "@rell/core";

/** "/" means the API is served on this same origin (production, through the rewrite in next.config). */
const configuredApi = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";
export const API_BASE_URL = configuredApi === "/" ? "" : configuredApi.replace(/\/$/, "");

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
  method?: "GET" | "POST" | "PUT" | "DELETE";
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

export function getSession(signal?: AbortSignal): Promise<AuthSession> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<AuthSession>("/api/auth/session", options);
}

export function logout(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/auth/logout", { method: "POST", body: {} });
}

export function startScan(): Promise<ScanResponse> {
  return request<ScanResponse>("/api/scans", { method: "POST", body: {} });
}

export function listDecisions(signal?: AbortSignal): Promise<DecisionsResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<DecisionsResponse>("/api/decisions", options);
}

export function chooseCandidate(decisionId: string, body: ChoiceRequest): Promise<DecisionsResponse> {
  return request<DecisionsResponse>(`/api/decisions/${segment(decisionId)}/choice`, { method: "POST", body });
}

export function buildNextStep(decisionId: string): Promise<BuiltStep> {
  return request<BuiltStep>(`/api/decisions/${segment(decisionId)}/steps/next`, { method: "POST", body: {} });
}

export function submitSignature(stepId: string, body: SignatureRequest): Promise<StepResult> {
  return request<StepResult>(`/api/steps/${segment(stepId)}/signature`, { method: "POST", body });
}

export function recordWalletSubmitted(stepId: string, body: WalletSubmittedRequest): Promise<StepResult> {
  return request<StepResult>(`/api/steps/${segment(stepId)}/wallet-submitted`, { method: "POST", body });
}

export function declineDecision(decisionId: string): Promise<DecisionsResponse> {
  return request<DecisionsResponse>(`/api/decisions/${segment(decisionId)}/decline`, { method: "POST", body: {} });
}

/** Returns StepResult while a step is settling, otherwise the step and the current decisions. */
export function getStep(stepId: string): Promise<StepResult | { step: Step; decisions: DecisionsResponse }> {
  return request<StepResult | { step: Step; decisions: DecisionsResponse }>(`/api/steps/${segment(stepId)}`);
}

export function getHoldings(signal?: AbortSignal): Promise<HoldingsResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<HoldingsResponse>("/api/holdings", options);
}

export function getActivity(signal?: AbortSignal): Promise<ActivityResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<ActivityResponse>("/api/activity", options);
}

export function deleteMyData(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/me", { method: "DELETE" });
}

export function getLimits(signal?: AbortSignal): Promise<LimitsResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<LimitsResponse>("/api/limits", options);
}

export function createLimitsChallenge(limits: OwnerLimits): Promise<LimitsChallenge> {
  return request<LimitsChallenge>("/api/limits/challenge", { method: "POST", body: limits });
}

export function putLimits(body: LimitsUpdateRequest): Promise<LimitsResponse> {
  return request<LimitsResponse>("/api/limits", { method: "PUT", body });
}

export type { TelegramStatus } from "@rell/core";

export function getTelegramStatus(signal?: AbortSignal): Promise<TelegramStatus> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<TelegramStatus>("/api/telegram/link", options);
}

export function createTelegramLink(): Promise<TelegramLink> {
  return request<TelegramLink>("/api/telegram/link", { method: "POST", body: {} });
}

export function deleteTelegramLink(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/telegram/link", { method: "DELETE" });
}

export function getAudit(signal?: AbortSignal): Promise<AuditResponse> {
  const options: RequestOptions = signal === undefined ? {} : { signal };
  return request<AuditResponse>("/api/audit", options);
}

export function getProof(): Promise<ProofResponse> {
  return request<ProofResponse>("/api/proof");
}

export function getStatus(): Promise<StatusResponse> {
  return request<StatusResponse>("/api/status");
}

export interface HealthResponse {
  ok: boolean;
  network: Network;
  at: string;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/healthz");
}

export function getAgents(): Promise<AgentsResponse> {
  return request<AgentsResponse>("/api/agents");
}
