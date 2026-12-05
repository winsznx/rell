import { appendFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";
import { AccountId, Client, PrivateKey, TokenId } from "@hiero-ledger/sdk";

const envPath = resolve(import.meta.dirname, "../../.env");
if (existsSync(envPath)) config({ path: envPath, quiet: true });

export const TESTNET = {
  mirror: process.env.MIRROR_URL ?? "https://testnet.mirrornode.hedera.com",
  routerV1: AccountId.fromString("0.0.19264"),
  whbar: TokenId.fromString("0.0.15058"),
  sauce: TokenId.fromString("0.0.1183558"),
} as const;

export function hashscanTx(txId: string): string {
  return `https://hashscan.io/testnet/transaction/${txId}`;
}

export function longZeroAddress(id: AccountId | TokenId): string {
  return `0x${id.toEvmAddress()}`;
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in .env`);
  return value;
}

export interface TestAccount {
  client: Client;
  accountId: AccountId;
  key: PrivateKey;
  evmAddress: string;
}

interface MirrorAccount {
  account: string;
  evm_address: string;
  balance: { balance: number; tokens: { token_id: string; balance: number }[] };
}

export async function loadAccount(role: string): Promise<TestAccount> {
  const key = PrivateKey.fromStringECDSA(requireEnv(`${role}_KEY`));
  const keyEvm = `0x${key.publicKey.toEvmAddress()}`;
  const idName = `${role}_ACCOUNT_ID`;
  let id = process.env[idName];
  if (!id) {
    const found = await mirror<MirrorAccount>(`/api/v1/accounts/${keyEvm}`).catch(() => null);
    if (!found) throw new Error(`${role} has no testnet account yet. Fund ${keyEvm} from the faucet first.`);
    id = found.account;
    appendFileSync(envPath, `${idName}=${id}\n`);
    process.env[idName] = id;
  }
  const accountId = AccountId.fromString(id);
  const info = await mirror<MirrorAccount>(`/api/v1/accounts/${accountId}`);
  const client = Client.forTestnet().setOperator(accountId, key);
  return { client, accountId, key, evmAddress: info.evm_address };
}

export async function balances(accountId: AccountId): Promise<{ tinybar: bigint; token: (id: TokenId) => bigint }> {
  const info = await mirror<MirrorAccount>(`/api/v1/accounts/${accountId}`);
  const byToken = new Map(info.balance.tokens.map((t) => [t.token_id, BigInt(t.balance)]));
  return {
    tinybar: BigInt(info.balance.balance),
    token: (id) => byToken.get(id.toString()) ?? 0n,
  };
}

export async function isAssociated(accountId: AccountId, tokenId: TokenId): Promise<boolean> {
  const body = await mirror<{ tokens: unknown[] }>(`/api/v1/accounts/${accountId}/tokens?token.id=${tokenId}`);
  return body.tokens.length > 0;
}

export async function mirror<T>(path: string): Promise<T> {
  const url = `${TESTNET.mirror}${path}`;
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`Mirror ${res.status} for ${path}: ${await res.text()}`);
  return (await res.json()) as T;
}

export async function mirrorCall(to: string, data: string, from?: string): Promise<string> {
  const res = await fetch(`${TESTNET.mirror}/api/v1/contracts/call`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ to, data, from, block: "latest", estimate: false }),
  });
  if (!res.ok) throw new Error(`contracts/call ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { result: string };
  return body.result;
}

interface MirrorTransaction {
  transaction_id: string;
  result: string;
  charged_tx_fee: number;
  consensus_timestamp: string;
}

export async function waitForMirrorTx(txId: string, timeoutMs = 60_000): Promise<MirrorTransaction> {
  const mirrorId = txId.replace("@", "-").replace(/\.(?=\d+$)/, "-");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${TESTNET.mirror}/api/v1/transactions/${mirrorId}`);
    if (res.ok) {
      const body = (await res.json()) as { transactions: MirrorTransaction[] };
      const tx = body.transactions[0];
      if (tx) return tx;
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`Mirror node has no record of ${txId} after ${timeoutMs} ms`);
}

export function formatUnits(raw: bigint, decimals: number): string {
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}
