import type { Network } from "@rell/core";
import { registryFor } from "./registry.ts";

export class SourceUnavailableError extends Error {
  constructor(
    readonly source: string,
    message: string,
  ) {
    super(message);
    this.name = "SourceUnavailableError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

const MAX_ATTEMPTS = 4;
const TIMEOUT_MS = 10_000;

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJson<T>(url: string, init: RequestInit = {}, source = "mirror_node"): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json", ...init.headers } });
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await sleep(400 * 2 ** attempt);
      continue;
    }
    if (res.status === 404) throw new NotFoundError(`${url} returned 404`);
    if (res.status === 429 || res.status >= 500) {
      lastError = `HTTP ${res.status}`;
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (!res.ok) {
      throw new SourceUnavailableError(source, `${url} returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }
  throw new SourceUnavailableError(source, `${url} failed after ${MAX_ATTEMPTS} attempts: ${lastError}`);
}

export interface MirrorAccount {
  account: string;
  balance: { balance: number; timestamp: string; tokens: { token_id: string; balance: number }[] };
  deleted: boolean;
  evm_address: string | null;
  key: { _type: string; key: string } | null;
  max_automatic_token_associations: number;
  staked_node_id: number | null;
  staked_account_id: string | null;
  decline_reward: boolean;
  pending_reward: number;
}

export interface MirrorPendingAirdrop {
  amount: number;
  receiver_id: string;
  sender_id: string;
  serial_number: number | null;
  token_id: string;
}

export interface MirrorCryptoAllowance {
  amount: number;
  amount_granted: number;
  owner: string;
  spender: string;
  timestamp: { from: string; to: string | null };
}

export interface MirrorTokenAllowance extends MirrorCryptoAllowance {
  token_id: string;
}

export interface MirrorNftAllowance {
  approved_for_all: boolean;
  owner: string;
  spender: string;
  token_id: string;
  timestamp: { from: string; to: string | null };
}

export interface MirrorToken {
  token_id: string;
  name: string;
  symbol: string;
  memo: string;
  decimals: string;
  type: "FUNGIBLE_COMMON" | "NON_FUNGIBLE_UNIQUE";
  deleted: boolean;
  pause_status: "NOT_APPLICABLE" | "PAUSED" | "UNPAUSED";
  admin_key: unknown;
  supply_key: unknown;
  freeze_key: unknown;
  wipe_key: unknown;
  pause_key: unknown;
  kyc_key: unknown;
  custom_fees: { fixed_fees: unknown[]; fractional_fees?: unknown[]; royalty_fees?: unknown[] };
  total_supply: string;
}

export interface MirrorTransfer {
  account: string;
  amount: number;
  is_approval: boolean;
}

export interface MirrorTransaction {
  transaction_id: string;
  consensus_timestamp: string;
  name: string;
  result: string;
  charged_tx_fee: number;
  memo_base64: string;
  entity_id: string | null;
  transfers: MirrorTransfer[];
  token_transfers?: (MirrorTransfer & { token_id: string })[];
}

export interface MirrorNode {
  node_id: number;
  node_account_id: string;
  description: string;
  decline_reward: boolean;
  stake: number;
  max_stake: number;
  stake_rewarded: number;
}

type Paged<K extends string, T> = { links: { next: string | null } } & Record<K, T[]>;

export class MirrorClient {
  readonly baseUrl: string;

  constructor(readonly network: Network, baseUrl?: string) {
    this.baseUrl = baseUrl ?? registryFor(network).mirrorUrl;
  }

  get<T>(path: string): Promise<T> {
    return fetchJson<T>(`${this.baseUrl}${path}`);
  }

  async all<K extends string, T>(path: string, key: K, maxPages = 20): Promise<T[]> {
    const out: T[] = [];
    let next: string | null = path;
    for (let page = 0; next && page < maxPages; page++) {
      const body: Paged<K, T> = await this.get<Paged<K, T>>(next);
      out.push(...body[key]);
      next = body.links.next;
    }
    return out;
  }

  account(id: string): Promise<MirrorAccount> {
    return this.get<MirrorAccount>(`/api/v1/accounts/${id}`);
  }

  pendingAirdrops(id: string): Promise<MirrorPendingAirdrop[]> {
    return this.all(`/api/v1/accounts/${id}/airdrops/pending?limit=100`, "airdrops");
  }

  cryptoAllowances(id: string): Promise<MirrorCryptoAllowance[]> {
    return this.all(`/api/v1/accounts/${id}/allowances/crypto?limit=100`, "allowances");
  }

  tokenAllowances(id: string): Promise<MirrorTokenAllowance[]> {
    return this.all(`/api/v1/accounts/${id}/allowances/tokens?limit=100`, "allowances");
  }

  nftAllowances(id: string): Promise<MirrorNftAllowance[]> {
    return this.all(`/api/v1/accounts/${id}/allowances/nfts?limit=100`, "allowances");
  }

  token(id: string): Promise<MirrorToken> {
    return this.get<MirrorToken>(`/api/v1/tokens/${id}`);
  }

  async tokenBalance(tokenId: string, accountId: string): Promise<bigint> {
    const body = await this.get<{ balances: { account: string; balance: number }[] }>(
      `/api/v1/tokens/${tokenId}/balances?account.id=${accountId}`,
    );
    return BigInt(body.balances[0]?.balance ?? 0);
  }

  transactionsSince(id: string, sinceSeconds: number, maxPages = 10): Promise<MirrorTransaction[]> {
    return this.all(
      `/api/v1/transactions?account.id=${id}&timestamp=gte:${sinceSeconds}.000000000&order=desc&limit=100`,
      "transactions",
      maxPages,
    );
  }

  async transaction(txId: string): Promise<MirrorTransaction | null> {
    const mirrorId = txId.replace("@", "-").replace(/\.(?=\d+$)/, "-");
    try {
      const body = await this.get<{ transactions: MirrorTransaction[] }>(`/api/v1/transactions/${mirrorId}`);
      return body.transactions[0] ?? null;
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  nodes(): Promise<MirrorNode[]> {
    return this.all(`/api/v1/network/nodes?limit=25`, "nodes");
  }

  async nativeRewardRatePct(): Promise<number> {
    const body = await this.get<{ max_staking_reward_rate_per_hbar: number }>(`/api/v1/network/stake`);
    return (body.max_staking_reward_rate_per_hbar * 365) / 1_000_000;
  }

  async contractCall(to: string, data: string, options: { from?: string; block?: string; estimate?: boolean; gas?: number } = {}): Promise<string> {
    const body = await fetchJson<{ result: string }>(
      `${this.baseUrl}/api/v1/contracts/call`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ to, data, block: options.block ?? "latest", estimate: options.estimate ?? false, from: options.from, gas: options.gas }),
      },
      "contract_call",
    );
    return body.result;
  }
}
