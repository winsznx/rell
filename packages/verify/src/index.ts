import {
  AccountAllowanceApproveTransaction,
  AccountAllowanceDeleteTransaction,
  AccountUpdateTransaction,
  ContractExecuteTransaction,
  TokenAssociateTransaction,
  TokenClaimAirdropTransaction,
  Transaction,
} from "@hiero-ledger/sdk";
import { Interface } from "ethers";

/**
 * The one function that decides whether a transaction may be signed or submitted for an owner
 * (PRD 14.3). The browser runs it on the bytes before the wallet sees them, and the server runs
 * it again on the signed bytes before submitting. Anything not explicitly allowed is refused.
 */

export const MAX_VALIDITY_SECONDS = 180;

/**
 * Transaction.fromBytes in @hiero-ledger/sdk 2.90.1 (ESM sources, protobufjs 8) throws
 * "Cannot read properties of undefined (reading 'encode')" on the first decode in a process and
 * succeeds on every later call. One retry on exactly that error; anything else is a real failure.
 */
export function decodeTransaction(bytes: Uint8Array): Transaction {
  try {
    return Transaction.fromBytes(bytes);
  } catch (error) {
    if (error instanceof TypeError && /reading 'encode'/.test(error.message)) return Transaction.fromBytes(bytes);
    throw error;
  }
}
export const MAX_CLAIM_IDS = 10;
export const MAX_REVOKE_ENTRIES = 20;

export const ROUTER_ABI = new Interface([
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)",
]);

export interface ClaimExpectation {
  kind: "claim";
  airdrops: { senderId: string; tokenId: string; serial?: number }[];
}

export interface AssociateExpectation {
  kind: "associate";
  tokenIds: string[];
}

export interface ApproveExpectation {
  kind: "approve";
  tokenId: string;
  spender: string;
  amount: string;
}

export interface SwapExpectation {
  kind: "swap";
  router: string;
  tokenIn: string;
  whbar: string;
  amountIn: string;
  minOut: string;
}

export type RevokeEntry =
  | { type: "hbar"; spender: string }
  | { type: "token"; spender: string; tokenId: string }
  | { type: "nft_all"; spender: string; tokenId: string }
  | { type: "nft_serials"; tokenId: string; serials: number[] };

export interface RevokeExpectation {
  kind: "revoke";
  entries: RevokeEntry[];
}

export interface StakeExpectation {
  kind: "stake";
  nodeId: number;
}

export type StepExpectation =
  | ClaimExpectation
  | AssociateExpectation
  | ApproveExpectation
  | SwapExpectation
  | RevokeExpectation
  | StakeExpectation;

export interface VerifyContext {
  decisionId: string;
  owner: string;
  ownerEvm: string;
  /** The only accounts that may ever receive a token allowance (PRD S7). */
  allowedSpenders: string[];
  /** The only contracts that may ever be called (PRD S7). */
  allowedContracts: string[];
}

export type VerifyResult = { ok: true } | { ok: false; problems: string[] };

function eqId(a: { toString(): string } | null | undefined, b: string): boolean {
  return a != null && a.toString() === b;
}

function longZeroToId(address: string): string | null {
  const hex = address.toLowerCase().replace(/^0x/, "");
  if (hex.length !== 40 || !hex.startsWith("000000000000000000000000")) return null;
  return `0.0.${BigInt(`0x${hex}`).toString()}`;
}

function toBig(value: { toString(): string } | number | bigint | null | undefined): bigint {
  if (value == null) return 0n;
  return BigInt(value.toString());
}

function checkCommon(tx: Transaction, ctx: VerifyContext, problems: string[]): void {
  const txId = tx.transactionId;
  if (!eqId(txId?.accountId, ctx.owner)) problems.push(`payer is ${txId?.accountId?.toString() ?? "missing"}, expected the owner ${ctx.owner}`);
  if (tx.transactionMemo !== `rell:${ctx.decisionId}`) problems.push(`memo is "${tx.transactionMemo}", expected "rell:${ctx.decisionId}"`);
  if (tx.transactionValidDuration > MAX_VALIDITY_SECONDS) problems.push(`valid for ${tx.transactionValidDuration}s, limit ${MAX_VALIDITY_SECONDS}s`);
}

function verifyClaim(tx: Transaction, exp: ClaimExpectation, ctx: VerifyContext, problems: string[]): void {
  if (!(tx instanceof TokenClaimAirdropTransaction)) return void problems.push("expected a token claim airdrop transaction");
  const ids = tx.pendingAirdropIds;
  if (ids.length === 0 || ids.length > MAX_CLAIM_IDS) problems.push(`claim carries ${ids.length} airdrop IDs, allowed 1 to ${MAX_CLAIM_IDS}`);
  const seen = new Set<string>();
  for (const id of ids) {
    const key = `${id.senderId?.toString()}:${id.tokenId?.toString() ?? id.nftId?.tokenId.toString()}:${id.nftId?.serial.toString() ?? ""}`;
    if (seen.has(key)) problems.push(`duplicate pending airdrop ID ${key}`);
    seen.add(key);
    if (!eqId(id.receiverId, ctx.owner)) problems.push(`claim receiver ${id.receiverId?.toString()} is not the owner`);
  }
  const expected = new Set(exp.airdrops.map((a) => `${a.senderId}:${a.tokenId}:${a.serial ?? ""}`));
  if (seen.size !== expected.size || [...seen].some((k) => !expected.has(k))) problems.push("claimed airdrops differ from the card");
}

function verifyAssociate(tx: Transaction, exp: AssociateExpectation, ctx: VerifyContext, problems: string[]): void {
  if (!(tx instanceof TokenAssociateTransaction)) return void problems.push("expected a token associate transaction");
  if (!eqId(tx.accountId, ctx.owner)) problems.push("associate targets an account other than the owner");
  const got = (tx.tokenIds ?? []).map((t) => t.toString()).sort();
  const want = [...exp.tokenIds].sort();
  if (got.join(",") !== want.join(",")) problems.push(`associate tokens ${got.join(",")} differ from ${want.join(",")}`);
}

function verifyApprove(tx: Transaction, exp: ApproveExpectation, ctx: VerifyContext, problems: string[]): void {
  if (!(tx instanceof AccountAllowanceApproveTransaction)) return void problems.push("expected an allowance approve transaction");
  if (tx.hbarApprovals.length > 0) problems.push("HBAR allowances are never allowed");
  if (tx.tokenNftApprovals.length > 0) problems.push("NFT approvals are never allowed");
  if (tx.tokenApprovals.length !== 1) return void problems.push(`expected exactly one token allowance, found ${tx.tokenApprovals.length}`);
  const [approval] = tx.tokenApprovals;
  if (!approval) return;
  if (!ctx.allowedSpenders.includes(approval.spenderAccountId?.toString() ?? "")) problems.push(`spender ${approval.spenderAccountId?.toString()} is not allowed`);
  if (!eqId(approval.spenderAccountId, exp.spender)) problems.push("spender differs from the card");
  if (!eqId(approval.ownerAccountId, ctx.owner)) problems.push("allowance owner is not the owner");
  if (!eqId(approval.tokenId, exp.tokenId)) problems.push("allowance token differs from the card");
  if (toBig(approval.amount) !== BigInt(exp.amount)) problems.push(`allowance amount ${toBig(approval.amount)} differs from the exact ${exp.amount}`);
}

function verifySwap(tx: Transaction, exp: SwapExpectation, ctx: VerifyContext, problems: string[]): void {
  if (!(tx instanceof ContractExecuteTransaction)) return void problems.push("expected a contract call");
  const contract = tx.contractId?.toString() ?? "";
  if (!ctx.allowedContracts.includes(contract)) problems.push(`contract ${contract} is not allowed`);
  if (contract !== exp.router) problems.push("contract differs from the card");
  if (toBig(tx.payableAmount?.toTinybars()) !== 0n) problems.push("a token sale must not send HBAR");
  const params = tx.functionParameters;
  if (!params) return void problems.push("contract call has no function data");
  let decoded;
  try {
    decoded = ROUTER_ABI.parseTransaction({ data: `0x${Buffer.from(params).toString("hex")}` });
  } catch {
    return void problems.push("function data does not decode as an allowed router call");
  }
  if (decoded?.name !== "swapExactTokensForETH") return void problems.push(`function ${decoded?.name ?? "unknown"} is not allowed for this step`);
  const [amountIn, amountOutMin, path, to, deadline] = decoded.args as unknown as [bigint, bigint, string[], string, bigint];
  if (amountIn !== BigInt(exp.amountIn)) problems.push(`amount in ${amountIn} differs from ${exp.amountIn}`);
  if (amountOutMin !== BigInt(exp.minOut)) problems.push(`minimum out ${amountOutMin} differs from ${exp.minOut}`);
  if (to.toLowerCase() !== ctx.ownerEvm.toLowerCase()) problems.push(`recipient ${to} is not the owner`);
  if (path.length !== 2 || longZeroToId(path[0] ?? "") !== exp.tokenIn || longZeroToId(path[1] ?? "") !== exp.whbar) problems.push("swap path differs from the card");
  const validStart = toBig(tx.transactionId?.validStart?.seconds);
  if (deadline > validStart + BigInt(MAX_VALIDITY_SECONDS) + 5n) problems.push("swap deadline is further out than the validity window");
}

function verifyRevoke(tx: Transaction, exp: RevokeExpectation, ctx: VerifyContext, problems: string[]): void {
  const want = new Set(exp.entries.map(revokeKey));
  const got: string[] = [];
  if (tx instanceof AccountAllowanceApproveTransaction) {
    for (const a of tx.hbarApprovals) {
      if (toBig(a.amount?.toTinybars()) !== 0n) problems.push("revoke must set HBAR allowances to zero");
      if (!eqId(a.ownerAccountId, ctx.owner)) problems.push("allowance owner is not the owner");
      got.push(`hbar:${a.spenderAccountId?.toString()}`);
    }
    for (const a of tx.tokenApprovals) {
      if (toBig(a.amount) !== 0n) problems.push("revoke must set token allowances to zero");
      if (!eqId(a.ownerAccountId, ctx.owner)) problems.push("allowance owner is not the owner");
      got.push(`token:${a.spenderAccountId?.toString()}:${a.tokenId.toString()}`);
    }
    for (const a of tx.tokenNftApprovals) {
      if (a.allSerials !== false || (a.serialNumbers?.length ?? 0) > 0) problems.push("NFT entries may only remove an all-serials approval");
      if (!eqId(a.ownerAccountId, ctx.owner)) problems.push("allowance owner is not the owner");
      got.push(`nft_all:${a.spenderAccountId?.toString()}:${a.tokenId.toString()}`);
    }
  } else if (tx instanceof AccountAllowanceDeleteTransaction) {
    for (const a of tx.tokenNftAllowanceDeletions) {
      if (!eqId(a.ownerAccountId, ctx.owner)) problems.push("allowance owner is not the owner");
      got.push(`nft_serials:${a.tokenId.toString()}:${(a.serialNumbers ?? []).map(String).sort().join(",")}`);
    }
  } else {
    return void problems.push("expected an allowance transaction");
  }
  if (got.length === 0 || got.length > MAX_REVOKE_ENTRIES) problems.push(`revoke carries ${got.length} entries, allowed 1 to ${MAX_REVOKE_ENTRIES}`);
  if (got.length !== want.size || got.some((k) => !want.has(k))) problems.push("revoked entries differ from the card");
}

function revokeKey(entry: RevokeEntry): string {
  switch (entry.type) {
    case "hbar":
      return `hbar:${entry.spender}`;
    case "token":
      return `token:${entry.spender}:${entry.tokenId}`;
    case "nft_all":
      return `nft_all:${entry.spender}:${entry.tokenId}`;
    case "nft_serials":
      return `nft_serials:${entry.tokenId}:${entry.serials.map(String).sort().join(",")}`;
  }
}

function verifyStake(tx: Transaction, exp: StakeExpectation, ctx: VerifyContext, problems: string[]): void {
  if (!(tx instanceof AccountUpdateTransaction)) return void problems.push("expected an account update");
  if (!eqId(tx.accountId, ctx.owner)) problems.push("account update targets an account other than the owner");
  if (tx.stakedNodeId == null || Number(tx.stakedNodeId.toString()) !== exp.nodeId) problems.push(`staking node differs from node ${exp.nodeId}`);
  const touched: [string, unknown][] = [
    ["key", tx.key],
    ["receiver signature", tx.receiverSignatureRequired],
    ["proxy account", tx.proxyAccountId],
    ["auto renew period", tx.autoRenewPeriod],
    ["expiration", tx.expirationTime],
    ["memo", tx.accountMemo],
    ["auto associations", tx.maxAutomaticTokenAssociations],
    ["alias key", tx.aliasKey],
    ["staked account", tx.stakedAccountId],
  ];
  for (const [name, value] of touched) if (value != null) problems.push(`account update must not change ${name}`);
  if (tx.declineStakingRewards === true) problems.push("account update must not decline rewards");
  if (tx.hooksToCreate.length > 0 || tx.hooksToDelete.length > 0) problems.push("account update must not change hooks");
}

/**
 * Accepts a transaction built by any copy of the SDK. Re-decoding through this package's own copy
 * makes the type checks independent of which SDK instance built it (the version split in PRD 2.4).
 */
export function verifyTransaction(input: { toBytes(): Uint8Array }, expected: StepExpectation, ctx: VerifyContext): VerifyResult {
  let tx: Transaction;
  try {
    tx = decodeTransaction(input.toBytes());
  } catch (error) {
    return { ok: false, problems: [`transaction does not round-trip: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const problems: string[] = [];
  checkCommon(tx, ctx, problems);
  switch (expected.kind) {
    case "claim":
      verifyClaim(tx, expected, ctx, problems);
      break;
    case "associate":
      verifyAssociate(tx, expected, ctx, problems);
      break;
    case "approve":
      verifyApprove(tx, expected, ctx, problems);
      break;
    case "swap":
      verifySwap(tx, expected, ctx, problems);
      break;
    case "revoke":
      verifyRevoke(tx, expected, ctx, problems);
      break;
    case "stake":
      verifyStake(tx, expected, ctx, problems);
      break;
  }
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

export function verifyTransactionBytes(bytes: Uint8Array, expected: StepExpectation, ctx: VerifyContext): VerifyResult {
  let tx: Transaction;
  try {
    tx = decodeTransaction(bytes);
  } catch (error) {
    return { ok: false, problems: [`bytes do not decode as a Hedera transaction: ${error instanceof Error ? error.message : String(error)}`] };
  }
  return verifyTransaction({ toBytes: () => tx.toBytes() }, expected, ctx);
}
export * from "./plan.ts";
