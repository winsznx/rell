import type { Network } from "@rell/core";
import { fetchJson, type MirrorClient } from "./mirror.ts";
import { longZero } from "./registry.ts";

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; usd: number | null }>();

async function geckoUsd(tokenId: string): Promise<number | null> {
  const hit = cache.get(tokenId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.usd;
  const address = longZero(tokenId);
  const body = await fetchJson<{ data?: { attributes?: { token_prices?: Record<string, string | null> } } }>(
    `https://api.geckoterminal.com/api/v2/simple/networks/hedera-hashgraph/token_price/${address}`,
    {},
    "geckoterminal",
  );
  const raw = body.data?.attributes?.token_prices?.[address];
  const usd = raw ? Number(raw) : null;
  cache.set(tokenId, { at: Date.now(), usd: usd && Number.isFinite(usd) && usd > 0 ? usd : null });
  return cache.get(tokenId)?.usd ?? null;
}

/**
 * Gap between the SaucerSwap router quote and GeckoTerminal's token price, in basis points (PRD 12.4).
 * GeckoTerminal indexes SaucerSwap pools, so this is a sanity check, not an independent market.
 * Null on testnet (not indexed) and when either price is missing.
 */
export async function secondPriceDiffBps(mirror: MirrorClient, network: Network, tokenId: string, amount: bigint, decimals: number, quoteTinybar: bigint): Promise<number | null> {
  if (network !== "mainnet" || amount === 0n) return null;
  const [gecko, rate] = await Promise.all([
    geckoUsd(tokenId),
    mirror.get<{ current_rate: { cent_equivalent: number; hbar_equivalent: number } }>("/api/v1/network/exchangerate"),
  ]);
  if (gecko === null) return null;
  const hbarUsd = rate.current_rate.cent_equivalent / rate.current_rate.hbar_equivalent / 100;
  const tokens = Number(amount) / 10 ** decimals;
  const saucerUsd = ((Number(quoteTinybar) / 1e8) * hbarUsd) / tokens;
  return Math.round((Math.abs(saucerUsd - gecko) / gecko) * 10_000);
}
