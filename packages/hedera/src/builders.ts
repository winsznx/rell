import {
  AccountAllowanceApproveTransaction,
  AccountAllowanceDeleteTransaction,
  AccountId,
  AccountUpdateTransaction,
  ContractExecuteTransaction,
  ContractId,
  Hbar,
  NftId,
  PendingAirdropId,
  Timestamp,
  TokenAssociateTransaction,
  TokenClaimAirdropTransaction,
  TokenId,
  type Transaction,
  TransactionId,
} from "@hiero-ledger/sdk";
import {
  MAX_CLAIM_IDS,
  MAX_REVOKE_ENTRIES,
  MAX_VALIDITY_SECONDS,
  ROUTER_ABI,
  type StepExpectation,
} from "@rell/verify";
import { longZero } from "./registry.ts";

/** Swap token to HBAR: observed 870,000 to 994,000 gas (PRD 18.3). */
export const SWAP_TOKEN_FOR_HBAR_GAS = 1_120_000;

export interface BuildContext {
  owner: string;
  ownerEvm: string;
  decisionId: string;
  /** One node so the wallet signs exactly one body. */
  nodeAccountId: string;
  /** Consensus-adjacent start time in seconds; defaults to now minus a small skew allowance. */
  validStartSeconds?: number;
}

function finish<T extends Transaction>(tx: T, ctx: BuildContext): T {
  const start = ctx.validStartSeconds ?? Math.floor(Date.now() / 1000) - 5;
  tx.setTransactionId(TransactionId.withValidStart(AccountId.fromString(ctx.owner), new Timestamp(start, 0)))
    .setNodeAccountIds([AccountId.fromString(ctx.nodeAccountId)])
    .setTransactionValidDuration(MAX_VALIDITY_SECONDS)
    .setTransactionMemo(`rell:${ctx.decisionId}`)
    .setMaxTransactionFee(new Hbar(20));
  return tx.freeze();
}

export function buildStep(expected: StepExpectation, ctx: BuildContext): Transaction {
  switch (expected.kind) {
    case "claim": {
      if (expected.airdrops.length === 0 || expected.airdrops.length > MAX_CLAIM_IDS) {
        throw new Error(`A claim carries 1 to ${MAX_CLAIM_IDS} airdrops`);
      }
      const tx = new TokenClaimAirdropTransaction();
      for (const a of expected.airdrops) {
        const base = { senderId: AccountId.fromString(a.senderId), receiverId: AccountId.fromString(ctx.owner) };
        tx.addPendingAirdropId(
          a.serial === undefined
            ? new PendingAirdropId({ ...base, tokenId: TokenId.fromString(a.tokenId) })
            : new PendingAirdropId({ ...base, nftId: new NftId(TokenId.fromString(a.tokenId), a.serial) }),
        );
      }
      return finish(tx, ctx);
    }
    case "associate":
      return finish(
        new TokenAssociateTransaction().setAccountId(ctx.owner).setTokenIds(expected.tokenIds.map((t) => TokenId.fromString(t))),
        ctx,
      );
    case "approve":
      return finish(
        new AccountAllowanceApproveTransaction().approveTokenAllowance(
          TokenId.fromString(expected.tokenId),
          AccountId.fromString(ctx.owner),
          AccountId.fromString(expected.spender),
          BigInt(expected.amount),
        ),
        ctx,
      );
    case "swap": {
      const start = ctx.validStartSeconds ?? Math.floor(Date.now() / 1000) - 5;
      const deadline = BigInt(start + MAX_VALIDITY_SECONDS);
      const data = ROUTER_ABI.encodeFunctionData("swapExactTokensForETH", [
        BigInt(expected.amountIn),
        BigInt(expected.minOut),
        [longZero(expected.tokenIn), longZero(expected.whbar)],
        ctx.ownerEvm,
        deadline,
      ]);
      return finish(
        new ContractExecuteTransaction()
          .setContractId(ContractId.fromString(expected.router))
          .setGas(SWAP_TOKEN_FOR_HBAR_GAS)
          .setFunctionParameters(Buffer.from(data.slice(2), "hex")),
        { ...ctx, validStartSeconds: start },
      );
    }
    case "revoke": {
      if (expected.entries.length === 0 || expected.entries.length > MAX_REVOKE_ENTRIES) {
        throw new Error(`A revoke carries 1 to ${MAX_REVOKE_ENTRIES} entries`);
      }
      const serialDeletes = expected.entries.filter((e) => e.type === "nft_serials");
      if (serialDeletes.length > 0) {
        if (serialDeletes.length !== expected.entries.length) throw new Error("NFT serial deletions go in their own transaction");
        const tx = new AccountAllowanceDeleteTransaction();
        for (const e of serialDeletes) {
          for (const serial of e.serials) tx.deleteAllTokenNftAllowances(new NftId(TokenId.fromString(e.tokenId), serial), ctx.owner);
        }
        return finish(tx, ctx);
      }
      const tx = new AccountAllowanceApproveTransaction();
      const owner = AccountId.fromString(ctx.owner);
      for (const e of expected.entries) {
        if (e.type === "hbar") tx.approveHbarAllowance(owner, AccountId.fromString(e.spender), Hbar.fromTinybars(0));
        if (e.type === "token") tx.approveTokenAllowance(TokenId.fromString(e.tokenId), owner, AccountId.fromString(e.spender), 0);
        if (e.type === "nft_all") tx.deleteTokenNftAllowanceAllSerials(TokenId.fromString(e.tokenId), owner, AccountId.fromString(e.spender));
      }
      return finish(tx, ctx);
    }
    case "stake":
      return finish(new AccountUpdateTransaction().setAccountId(ctx.owner).setStakedNodeId(expected.nodeId), ctx);
  }
}
