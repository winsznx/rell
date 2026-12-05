import type { Refusal, RefusalCode } from "./types.ts";

/** Fixed refusal text from PRD section 9.6. Placeholders are filled by code, never by a model. */
export const REFUSAL_TEXT: Record<RefusalCode, string> = {
  lure: "Looks like a trap. It pushes you to a site or a reward. Never type your recovery phrase.",
  impersonation: "Fake {symbol}. This is token {id}. The real one is {realId}.",
  unknown_token: "No market found, so no way to price it.",
  thin_pool: "Pool too small: {poolHbar} HBAR. Rell needs {min}.",
  price_impact: "Selling would move the price {impact}%. Your limit is {max}%.",
  slippage: "Price moved. You'd get {now} HBAR, under your minimum of {min}.",
  price_disagreement: "Two price sources differ by {diff}%.",
  fees_exceed_value: "Costs about {fees} HBAR to get about {value}.",
  over_limit: "{amount} HBAR is over your {limitName} limit of {limit}.",
  custom_fee_token: "This token takes its own fee on transfer. Rell won't sell it.",
  paused: "{protocol} has paused this action.",
  sender_gone: "The sender no longer holds these tokens.",
  checker_veto: "Second agent said no: {reason}",
  tx_mismatch: "The signed transaction didn't match what you saw.",
  stale: "Older than {minutes} minutes. Check again.",
  key_type: "This account needs more than one signature. Rell can look, not act.",
};

export const REFUSAL_FOOTER = "Nothing moved.";

const PLACEHOLDER = /\{(\w+)\}/g;

export function placeholdersOf(code: RefusalCode): string[] {
  return [...REFUSAL_TEXT[code].matchAll(PLACEHOLDER)].map((m) => m[1] ?? "");
}

export function renderRefusal(refusal: Refusal): string {
  return REFUSAL_TEXT[refusal.code].replace(PLACEHOLDER, (_, key: string) => {
    const value = refusal.params[key];
    if (value === undefined) throw new Error(`Refusal ${refusal.code} is missing {${key}}`);
    return value;
  });
}
