import type { OwnerLimits, Refusal } from "./types.ts";
import { formatHbar, toBigInt } from "./units.ts";

export const DAY_MS = 86_400_000;

/** One approved action's spend: the HBAR value that left the account, at the time it was approved. */
export interface SpendEntry {
  at: number;
  tinybar: bigint;
}

/**
 * What an action sends out of the account (AC11.1). Fees are shown elsewhere and never counted.
 * - `hbar_out`: HBAR leaving the account, for example a deposit.
 * - `token_sale`: tokens sold, counted at their HBAR value.
 * - `none`: claims, revokes, staking changes, associations.
 */
export type Outflow =
  | { kind: "hbar_out"; tinybar: bigint }
  | { kind: "token_sale"; hbarValueTinybar: bigint }
  | { kind: "none" };

export function spendOf(outflows: readonly Outflow[]): bigint {
  let total = 0n;
  for (const outflow of outflows) {
    const value = outflow.kind === "hbar_out" ? outflow.tinybar : outflow.kind === "token_sale" ? outflow.hbarValueTinybar : 0n;
    if (value < 0n) throw new RangeError("An outflow cannot be negative");
    total += value;
  }
  return total;
}

/** Spend inside the rolling window `(now - 24h, now]`. */
export function spentInWindow(ledger: readonly SpendEntry[], now: number): bigint {
  let total = 0n;
  for (const entry of ledger) {
    if (entry.at > now - DAY_MS && entry.at <= now) total += entry.tinybar;
  }
  return total;
}

export function remainingToday(ledger: readonly SpendEntry[], now: number, limits: OwnerLimits): bigint {
  const remaining = toBigInt(limits.perDayTinybar, "perDayTinybar") - spentInWindow(ledger, now);
  return remaining > 0n ? remaining : 0n;
}

export interface LimitCheckInput {
  amountTinybar: bigint;
  ledger: readonly SpendEntry[];
  now: number;
  limits: OwnerLimits;
}

function overLimit(amount: bigint, limitName: string, limit: bigint): Refusal {
  return {
    code: "over_limit",
    params: { amount: formatHbar(amount, "exact"), limitName, limit: formatHbar(limit, "exact") },
  };
}

/**
 * Per-action, then rolling 24 hour. The daily refusal reports what the day's total would become,
 * so the number shown is the one that breaks the limit.
 */
export function checkLimits({ amountTinybar, ledger, now, limits }: LimitCheckInput): Refusal | null {
  if (amountTinybar < 0n) throw new RangeError("A spend amount cannot be negative");
  const perAction = toBigInt(limits.perActionTinybar, "perActionTinybar");
  const perDay = toBigInt(limits.perDayTinybar, "perDayTinybar");
  if (amountTinybar > perAction) return overLimit(amountTinybar, "per-action", perAction);
  const dayTotal = spentInWindow(ledger, now) + amountTinybar;
  if (dayTotal > perDay) return overLimit(dayTotal, "daily", perDay);
  return null;
}
