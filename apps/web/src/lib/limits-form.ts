import type { OwnerLimits } from "@rell/core";
import { bpsToPercentText, parseHbarInput, parsePercentInput, tinybarToHbarInput } from "./format";

export interface LimitsDraft {
  perAction: string;
  perDay: string;
  reserve: string;
  maxImpact: string;
  slippage: string;
}

export type LimitsField = keyof LimitsDraft;

export const LIMIT_FIELDS: { key: LimitsField; label: string; unit: string }[] = [
  { key: "perAction", label: "Most per action", unit: "HBAR" },
  { key: "perDay", label: "Most per day", unit: "HBAR" },
  { key: "reserve", label: "Always keep", unit: "HBAR" },
  { key: "maxImpact", label: "Max price move", unit: "%" },
  { key: "slippage", label: "Max shortfall", unit: "%" },
];

const ONE_HBAR = 100_000_000n;

export function draftOf(limits: OwnerLimits): LimitsDraft {
  return {
    perAction: tinybarToHbarInput(limits.perActionTinybar),
    perDay: tinybarToHbarInput(limits.perDayTinybar),
    reserve: tinybarToHbarInput(limits.reserveFloorTinybar),
    maxImpact: bpsToPercentText(limits.maxImpactBps),
    slippage: bpsToPercentText(limits.slippageBps),
  };
}

/** Mirrors the server's rules so the owner sees the same messages before anything is signed. */
export function validateDraft(draft: LimitsDraft): { limits: OwnerLimits } | { field: LimitsField; message: string } {
  const perAction = parseHbarInput(draft.perAction);
  if (perAction === null || BigInt(perAction) < ONE_HBAR) return { field: "perAction", message: "Most per action must be at least 1 HBAR." };
  const perDay = parseHbarInput(draft.perDay);
  if (perDay === null || BigInt(perDay) < BigInt(perAction)) return { field: "perDay", message: "Most per day can't be less than most per action." };
  const reserve = parseHbarInput(draft.reserve);
  if (reserve === null || BigInt(reserve) < 20n * ONE_HBAR) return { field: "reserve", message: "Always keep must be at least 20 HBAR." };
  const maxImpact = parsePercentInput(draft.maxImpact);
  if (maxImpact === null || maxImpact < 10 || maxImpact > 500) return { field: "maxImpact", message: "Max price move must be between 0.1 and 5.0%." };
  const slippage = parsePercentInput(draft.slippage);
  if (slippage === null || slippage < 30 || slippage > 300) return { field: "slippage", message: "Max shortfall must be between 0.3 and 3.0%." };
  return { limits: { perActionTinybar: perAction, perDayTinybar: perDay, reserveFloorTinybar: reserve, maxImpactBps: maxImpact, slippageBps: slippage } };
}
