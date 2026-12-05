import { DEFAULT_FEES } from "../src/fees.ts";
import type { AirdropInput } from "../src/airdrop.ts";
import type { ReviewedToken } from "../src/impersonation.ts";
import { DEFAULT_LIMITS, type TokenFacts } from "../src/types.ts";

export const HBAR = 100_000_000n;
export const NOW = Date.parse("2026-12-05T12:00:00Z");

export const REVIEWED_MAINNET: readonly ReviewedToken[] = [
  { tokenId: "0.0.731861", symbol: "SAUCE", name: "SaucerSwap" },
  { tokenId: "0.0.456858", symbol: "USDC", name: "USD Coin" },
  { tokenId: "0.0.834116", symbol: "HBARX", name: "HBARX" },
  { tokenId: "0.0.1456986", symbol: "WHBAR", name: "Wrapped Hbar" },
];

export function token(overrides: Partial<TokenFacts> = {}): TokenFacts {
  return {
    tokenId: "0.0.9000001",
    name: "Plain Token",
    symbol: "PLN",
    memo: "",
    decimals: 8,
    reviewed: false,
    deleted: false,
    paused: false,
    hasCustomFees: false,
    keys: { admin: false, supply: false, freeze: false, wipe: false, pause: false, kyc: false },
    ...overrides,
  };
}

/** Worked example A (12.8): unreviewed token, quote 400.1 HBAR, pool 50,875 HBAR, impact 0.79%. */
export function exampleA(overrides: Partial<AirdropInput> = {}): AirdropInput {
  return {
    network: "mainnet",
    token: token(),
    isNft: false,
    senders: [{ accountId: "0.0.7000001", amount: "79600000000", senderHolds: true }],
    serialNumbers: [],
    listed: true,
    pool: { poolId: "0.0.8000001", reserveHbarTinybar: (50_875n * HBAR).toString(), reserveToken: "10000000000000" },
    quoteTinybar: "40010000000",
    secondPriceDiffBps: 120,
    reviewedTokens: REVIEWED_MAINNET,
    fees: DEFAULT_FEES,
    limits: DEFAULT_LIMITS,
    spendLedger: [],
    now: NOW,
    ...overrides,
  };
}
