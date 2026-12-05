import type { Network } from "@rell/core";

const MIRROR_BASE: Record<Network, string> = {
  testnet: "https://testnet.mirrornode.hedera.com",
  mainnet: "https://mainnet-public.mirrornode.hedera.com",
};

export type AccountPresence = "exists" | "missing" | "unknown";

/** Existence probe used only when the Rell API cannot answer. */
export async function probeAccount(accountId: string, network: Network, signal: AbortSignal): Promise<AccountPresence> {
  try {
    const response = await fetch(`${MIRROR_BASE[network]}/api/v1/accounts/${encodeURIComponent(accountId)}?transactions=false`, {
      signal,
      cache: "no-store",
    });
    if (response.status === 404) return "missing";
    return response.ok ? "exists" : "unknown";
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    return "unknown";
  }
}
