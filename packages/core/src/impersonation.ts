import { skeletonVariants } from "./fold.ts";
import type { Network, Refusal } from "./types.ts";

export interface ReviewedToken {
  tokenId: string;
  symbol: string;
  name: string;
}

export interface KnownAsset {
  symbol: string;
  native: boolean;
  /** Token ID per network, null where none is known. */
  ids: Readonly<Record<Network, string | null>>;
}

/** Section 13.3 names, with IDs from sections 18.1 and 18.4. */
export const KNOWN_ASSETS: readonly KnownAsset[] = [
  { symbol: "HBAR", native: true, ids: { mainnet: null, testnet: null } },
  { symbol: "ℏ", native: true, ids: { mainnet: null, testnet: null } },
  { symbol: "USDC", native: false, ids: { mainnet: "0.0.456858", testnet: null } },
  { symbol: "SAUCE", native: false, ids: { mainnet: "0.0.731861", testnet: "0.0.1183558" } },
  { symbol: "HBARX", native: false, ids: { mainnet: "0.0.834116", testnet: null } },
  { symbol: "WHBAR", native: false, ids: { mainnet: "0.0.1456986", testnet: "0.0.15058" } },
];

export interface ImpersonationInput {
  tokenId: string;
  name: string;
  symbol: string;
}

export interface Impersonation {
  /** Symbol of the real asset being imitated, never the impersonator's own text. */
  symbol: string;
  id: string;
  /** Real token ID when known. Null for native HBAR. */
  realId: string | null;
  /** Network the real ID belongs to, which differs from the checked network when only a mainnet ID is known. */
  realIdNetwork: Network | null;
  native: boolean;
}

type Keys = readonly (readonly string[])[];

function keysOf(...texts: string[]): Keys {
  return texts.filter((text) => text.trim() !== "").map((text) => skeletonVariants(text));
}

function sameSkeleton(a: Keys, b: Keys): boolean {
  return a.some((left) => b.some((right) => left.some((variant, i) => variant !== "" && variant === right[i])));
}

/**
 * Section 13.3: the skeleton of the symbol or name equals that of a reviewed token or a known
 * asset, and the token ID differs. Known assets without an ID on this network do not flag tokens
 * that are themselves in the reviewed list; that list is the authority there.
 */
export function detectImpersonation(
  token: ImpersonationInput,
  reviewed: readonly ReviewedToken[],
  network: Network,
): Impersonation | null {
  const tokenKeys = keysOf(token.symbol, token.name);
  if (tokenKeys.length === 0) return null;
  const tokenIsReviewed = reviewed.some((entry) => entry.tokenId === token.tokenId);

  for (const asset of KNOWN_ASSETS) {
    const localId = asset.ids[network];
    if (localId === token.tokenId) continue;
    if (!asset.native && localId === null && tokenIsReviewed) continue;
    if (!sameSkeleton(tokenKeys, keysOf(asset.symbol))) continue;
    const realId = localId ?? asset.ids.mainnet;
    return {
      symbol: asset.symbol,
      id: token.tokenId,
      realId,
      realIdNetwork: realId === null ? null : localId !== null ? network : "mainnet",
      native: asset.native,
    };
  }

  for (const entry of reviewed) {
    if (entry.tokenId === token.tokenId) continue;
    if (!sameSkeleton(tokenKeys, keysOf(entry.symbol, entry.name))) continue;
    return { symbol: entry.symbol, id: token.tokenId, realId: entry.tokenId, realIdNetwork: network, native: false };
  }

  return null;
}

export function impersonationRefusal(found: Impersonation, network: Network): Refusal {
  const realId =
    found.realId === null
      ? "native HBAR, which is not a token"
      : found.realIdNetwork !== null && found.realIdNetwork !== network
        ? `${found.realId} on ${found.realIdNetwork}`
        : found.realId;
  return { code: "impersonation", params: { symbol: found.symbol, id: found.id, realId } };
}
