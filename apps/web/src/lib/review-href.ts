import type { Network } from "@rell/core";

export function reviewHref(accountId: string, findingId: string, network: Network): string {
  const base = `/a/${encodeURIComponent(accountId)}/review/${encodeURIComponent(findingId)}`;
  return network === "testnet" ? base : `${base}?network=${network}`;
}
