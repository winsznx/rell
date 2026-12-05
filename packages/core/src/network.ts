import type { Network } from "./types.ts";

/**
 * Contract and token IDs the browser and server both rely on when deciding what a transaction may
 * touch. Kept in code, not fetched, so a compromised server cannot change them (PRD 14.4, S7).
 */
export interface NetworkIds {
  routerV1: string;
  whbarToken: string;
  hashscan: string;
}

export const NETWORK_IDS: Readonly<Record<Network, NetworkIds>> = {
  mainnet: { routerV1: "0.0.3045981", whbarToken: "0.0.1456986", hashscan: "https://hashscan.io/mainnet" },
  testnet: { routerV1: "0.0.19264", whbarToken: "0.0.15058", hashscan: "https://hashscan.io/testnet" },
};
