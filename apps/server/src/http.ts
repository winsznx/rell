import { randomUUID } from "node:crypto";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export type ErrorCode =
  | "invalid_account"
  | "not_found"
  | "not_owner"
  | "rate_limited"
  | "source_unavailable"
  | "model_unavailable"
  | "conflict"
  | "internal"
  | "unauthorized"
  | "invalid_request"
  | "kill_switch"
  | string;

/** Error body from PRD 17.1. */
export function apiError(c: Context, status: ContentfulStatusCode, code: ErrorCode, message: string): Response {
  return c.json({ error: { code, message, requestId: c.get("requestId") ?? randomUUID() } }, status);
}

export const ACCOUNT_ID = /^0\.0\.\d{1,10}$/;

export function parseNetwork(value: string | undefined): "testnet" | "mainnet" | null {
  if (value === undefined || value === "testnet") return "testnet";
  if (value === "mainnet") return "mainnet";
  return null;
}

/** Fixed-window limiter per key. In memory: one server process (PRD 22). */
export class RateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const entry = this.hits.get(key);
    if (!entry || now - entry.windowStart >= this.windowMs) {
      this.hits.set(key, { windowStart: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }
}

export function clientIp(c: Context): string {
  const forwarded = c.req.header("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "local";
}
