import type { Network } from "@rell/core";

export function hashscanTransactionUrl(network: Network, txId: string): string {
  const [payer, validStart] = txId.split("@");
  const pathId = validStart === undefined ? txId : `${payer}-${validStart.replace(".", "-")}`;
  return `https://hashscan.io/${network}/transaction/${encodeURIComponent(pathId)}`;
}

export function hashscanAccountUrl(network: Network, accountId: string): string {
  return `https://hashscan.io/${network}/account/${encodeURIComponent(accountId)}`;
}

export function hashscanTopicUrl(network: Network, topicId: string): string {
  return `https://hashscan.io/${network}/topic/${encodeURIComponent(topicId)}`;
}
