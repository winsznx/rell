import type { Network } from "@rell/core";

export function hashscanTransactionUrl(network: Network, txId: string): string {
  const [payer, validStart] = txId.split("@");
  const pathId = validStart === undefined ? txId : `${payer}-${validStart.replace(".", "-")}`;
  return `https://hashscan.io/${network}/transaction/${encodeURIComponent(pathId)}`;
}
