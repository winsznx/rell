import type { Network } from "@rell/core";

export type SpenderName = "saucerswap_router" | "stader" | "whbar_contract" | "deprecated_router" | "known";

export interface KnownSpender {
  id: string;
  name: SpenderName;
  label: string;
}

export interface NetworkRegistry {
  network: Network;
  mirrorUrl: string;
  saucerswapApiUrl: string;
  hashscanUrl: string;
  routerV1: string;
  whbarToken: string;
  whbarContract: string;
  sauce: string;
  stader: { staking: string; undelegation: string; hbarx: string } | null;
  knownSpenders: KnownSpender[];
  /** Tokens whose symbol or name a stranger might copy (PRD 13.3). */
  protectedSymbols: Record<string, string>;
}

const MAINNET: NetworkRegistry = {
  network: "mainnet",
  mirrorUrl: "https://mainnet-public.mirrornode.hedera.com",
  saucerswapApiUrl: "https://api.saucerswap.finance",
  hashscanUrl: "https://hashscan.io/mainnet",
  routerV1: "0.0.3045981",
  whbarToken: "0.0.1456986",
  whbarContract: "0.0.1456985",
  sauce: "0.0.731861",
  stader: { staking: "0.0.1412503", undelegation: "0.0.1412465", hbarx: "0.0.834116" },
  knownSpenders: [
    { id: "0.0.3045981", name: "saucerswap_router", label: "SaucerSwap router" },
    { id: "0.0.3949434", name: "known", label: "SaucerSwap V2 router" },
    { id: "0.0.6755814", name: "known", label: "SaucerSwap router with fee" },
    { id: "0.0.4053945", name: "known", label: "SaucerSwap V2 positions" },
    { id: "0.0.1077627", name: "known", label: "SaucerSwap Masterchef" },
    { id: "0.0.1460199", name: "known", label: "SaucerSwap SAUCE staking" },
    { id: "0.0.1461860", name: "deprecated_router", label: "Old SaucerSwap router" },
    { id: "0.0.1062787", name: "deprecated_router", label: "Old SaucerSwap router" },
    { id: "0.0.1456985", name: "whbar_contract", label: "WHBAR contract" },
    { id: "0.0.1412503", name: "stader", label: "Stader" },
    { id: "0.0.1412465", name: "stader", label: "Stader" },
  ],
  protectedSymbols: {
    HBAR: "0.0.1456986",
    WHBAR: "0.0.1456986",
    SAUCE: "0.0.731861",
    USDC: "0.0.456858",
    HBARX: "0.0.834116",
  },
};

const TESTNET: NetworkRegistry = {
  network: "testnet",
  mirrorUrl: "https://testnet.mirrornode.hedera.com",
  saucerswapApiUrl: "https://test-api.saucerswap.finance",
  hashscanUrl: "https://hashscan.io/testnet",
  routerV1: "0.0.19264",
  whbarToken: "0.0.15058",
  whbarContract: "0.0.15057",
  sauce: "0.0.1183558",
  stader: null,
  knownSpenders: [
    { id: "0.0.19264", name: "saucerswap_router", label: "SaucerSwap router" },
    { id: "0.0.15057", name: "whbar_contract", label: "WHBAR contract" },
  ],
  protectedSymbols: {
    HBAR: "0.0.15058",
    WHBAR: "0.0.15058",
    SAUCE: "0.0.1183558",
    USDC: "0.0.5449",
    HBARX: "0.0.2231533",
  },
};

export function registryFor(network: Network): NetworkRegistry {
  return network === "mainnet" ? MAINNET : TESTNET;
}

export function longZero(id: string): string {
  const num = BigInt(id.split(".").at(-1) ?? "0");
  return `0x${num.toString(16).padStart(40, "0")}`;
}

export function idFromLongZero(address: string): string | null {
  const hex = address.toLowerCase().replace(/^0x/, "");
  if (hex.length !== 40 || !hex.startsWith("000000000000000000000000")) return null;
  return `0.0.${BigInt(`0x${hex}`).toString()}`;
}
