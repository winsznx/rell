import type { Network, PoolFacts } from "@rell/core";
import { Interface } from "ethers";
import type { MirrorClient } from "./mirror.ts";
import { fetchJson } from "./mirror.ts";
import { longZero, registryFor } from "./registry.ts";

interface ApiToken {
  id: string;
  name: string;
  symbol: string;
  decimals: number;
  dueDiligenceComplete: boolean | number;
  isFeeOnTransferToken: boolean | number;
}

interface ApiPool {
  id: number;
  contractId: string;
  tokenA: ApiToken;
  tokenB: ApiToken;
  tokenReserveA: string;
  tokenReserveB: string;
}

export interface SaucerSwapListing {
  tokenId: string;
  reviewed: boolean;
  feeOnTransfer: boolean;
  symbol: string;
  name: string;
  decimals: number;
}

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function saucerswapTokens(network: Network): Promise<Map<string, SaucerSwapListing>> {
  const base = registryFor(network).saucerswapApiUrl;
  return cached(`tokens:${network}`, async () => {
    const list = await fetchJson<ApiToken[]>(`${base}/tokens`, {}, "saucerswap_api");
    return new Map(
      list.map((t) => [
        t.id,
        {
          tokenId: t.id,
          reviewed: Boolean(t.dueDiligenceComplete),
          feeOnTransfer: Boolean(t.isFeeOnTransferToken),
          symbol: t.symbol,
          name: t.name,
          decimals: t.decimals,
        },
      ]),
    );
  });
}

/** V1 pool of the token against the network's current WHBAR, or null when none exists. */
export async function v1PoolAgainstHbar(network: Network, tokenId: string): Promise<PoolFacts | null> {
  const registry = registryFor(network);
  const pools = await cached(`pools:${network}`, () =>
    fetchJson<ApiPool[]>(`${registry.saucerswapApiUrl}/pools`, {}, "saucerswap_api"),
  );
  for (const pool of pools) {
    if (pool.tokenA.id === tokenId && pool.tokenB.id === registry.whbarToken) {
      return { poolId: pool.contractId, reserveToken: pool.tokenReserveA, reserveHbarTinybar: pool.tokenReserveB };
    }
    if (pool.tokenB.id === tokenId && pool.tokenA.id === registry.whbarToken) {
      return { poolId: pool.contractId, reserveToken: pool.tokenReserveB, reserveHbarTinybar: pool.tokenReserveA };
    }
  }
  return null;
}

const ROUTER = new Interface([
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
]);

/** Router quote through the mirror node (PRD D6). Returns the final output amount in base units. */
export async function quoteV1(mirror: MirrorClient, amountIn: bigint, path: string[]): Promise<bigint> {
  const registry = registryFor(mirror.network);
  const data = ROUTER.encodeFunctionData("getAmountsOut", [amountIn, path.map(longZero)]);
  const raw = await mirror.contractCall(longZero(registry.routerV1), data);
  const [amounts] = ROUTER.decodeFunctionResult("getAmountsOut", raw) as unknown as [bigint[]];
  const out = amounts.at(-1);
  if (out === undefined) throw new Error("Router returned no amounts");
  return out;
}
