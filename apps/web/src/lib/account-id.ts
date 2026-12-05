import type { Network } from "@rell/core";

const ACCOUNT_ID = /^\d{1,10}\.\d{1,10}\.\d{1,19}$/;

export function isAccountId(value: string): boolean {
  return ACCOUNT_ID.test(value);
}

export function parseNetwork(value: string | string[] | undefined): Network {
  return value === "mainnet" ? "mainnet" : "testnet";
}

export function checkHref(accountId: string, network: Network): string {
  const path = `/a/${encodeURIComponent(accountId)}`;
  return network === "testnet" ? path : `${path}?network=${network}`;
}

export function networkLabel(network: Network, readOnly: boolean): string {
  return readOnly ? `Hedera ${network} · read only` : `Hedera ${network}`;
}
