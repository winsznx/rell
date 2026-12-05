import type { AuditResponse } from "@rell/core";
import { API_BASE_URL } from "./api";

export type AuditSummary = { state: "verified" } | { state: "counted"; records: number } | { state: "unavailable" };

/** Feeds the fourth "How it runs" figure: 100% only while /audit verification passes (PRD 9.2). */
export async function auditSummary(): Promise<AuditSummary> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/audit`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) });
    if (!response.ok) return { state: "unavailable" };
    const body = (await response.json()) as AuditResponse;
    if (body.verification?.passed === true && body.rows.length > 0) return { state: "verified" };
    return { state: "counted", records: body.rows.length };
  } catch (cause) {
    console.warn("Audit summary unavailable", cause instanceof Error ? cause.message : cause);
    return { state: "unavailable" };
  }
}
