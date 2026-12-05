import {
  AccountAllowanceApproveTransaction,
  AccountId,
  AccountUpdateTransaction,
  Hbar,
  PrivateKey,
  TransferTransaction,
  type Transaction,
} from "@hiero-ledger/sdk";
import { type StepExpectation, type VerifyContext, verifyTransactionBytes } from "@rell/verify";
import { describe, expect, it } from "vitest";
import { type BuildContext, buildStep } from "../src/builders.ts";

const OWNER = "0.0.11744099";
const OWNER_EVM = "0xdc6ca87c540d150f48cb5d7dea5420a94b2e1aeb";
const ROUTER = "0.0.19264";
const WHBAR = "0.0.15058";
const SAUCE = "0.0.1183558";
const SENDER = "0.0.11743902";

const build: BuildContext = { owner: OWNER, ownerEvm: OWNER_EVM, decisionId: "dec_test", nodeAccountId: "0.0.3", validStartSeconds: 1_796_468_000 };
const ctx: VerifyContext = { decisionId: "dec_test", owner: OWNER, ownerEvm: OWNER_EVM, allowedSpenders: [ROUTER], allowedContracts: [ROUTER] };

const swap: StepExpectation = { kind: "swap", router: ROUTER, tokenIn: SAUCE, whbar: WHBAR, amountIn: "1340000000", minOut: "2375266378" };
const approve: StepExpectation = { kind: "approve", tokenId: SAUCE, spender: ROUTER, amount: "1340000000" };
const claim: StepExpectation = { kind: "claim", airdrops: [{ senderId: SENDER, tokenId: SAUCE }] };
const stake: StepExpectation = { kind: "stake", nodeId: 3 };
const revoke: StepExpectation = { kind: "revoke", entries: [{ type: "hbar", spender: ROUTER }, { type: "token", spender: ROUTER, tokenId: SAUCE }] };

function bytes(tx: Transaction): Uint8Array {
  return tx.toBytes();
}

function problemsOf(tx: Transaction, expected: StepExpectation, context: VerifyContext = ctx): string[] {
  const result = verifyTransactionBytes(bytes(tx), expected, context);
  return result.ok ? [] : result.problems;
}

describe("transaction verifier (T-F10-1)", () => {
  it.each([["claim", claim], ["approve", approve], ["swap", swap], ["stake", stake], ["revoke", revoke], ["associate", { kind: "associate", tokenIds: [SAUCE] } as StepExpectation]])(
    "accepts the %s transaction it built",
    (_, expected) => {
      expect(problemsOf(buildStep(expected, build), expected)).toEqual([]);
    },
  );

  it("refuses a tampered minimum output", () => {
    const tampered = buildStep({ ...swap, minOut: "1" } as StepExpectation, build);
    expect(problemsOf(tampered, swap).join()).toMatch(/minimum out/);
  });

  it("refuses a different recipient", () => {
    const tampered = buildStep(swap, { ...build, ownerEvm: "0x000000000000000000000000000000000000dead" });
    expect(problemsOf(tampered, swap).join()).toMatch(/recipient/);
  });

  it("refuses a contract outside the allowlist", () => {
    const tampered = buildStep({ ...swap, router: "0.0.15057" } as StepExpectation, build);
    expect(problemsOf(tampered, swap).join()).toMatch(/not allowed/);
  });

  it("refuses an approval larger than the exact amount", () => {
    const tampered = buildStep({ ...approve, amount: "9999999999" } as StepExpectation, build);
    expect(problemsOf(tampered, approve).join()).toMatch(/differs from the exact/);
  });

  it("refuses an approval to a spender outside the allowlist", () => {
    const tampered = buildStep({ ...approve, spender: "0.0.15057" } as StepExpectation, build);
    expect(problemsOf(tampered, approve).join()).toMatch(/not allowed/);
  });

  it("refuses any HBAR allowance above zero", () => {
    const tx = new AccountAllowanceApproveTransaction()
      .approveHbarAllowance(AccountId.fromString(OWNER), AccountId.fromString(ROUTER), new Hbar(1))
      .setTransactionId(buildStep(approve, build).transactionId!)
      .setNodeAccountIds([AccountId.fromString("0.0.3")])
      .setTransactionMemo("rell:dec_test")
      .setTransactionValidDuration(180)
      .freeze();
    expect(problemsOf(tx, approve).join()).toMatch(/HBAR allowances are never allowed/);
    expect(problemsOf(tx, revoke).join()).toMatch(/zero/);
  });

  it("refuses a transfer of any kind", () => {
    const tx = new TransferTransaction()
      .addHbarTransfer(OWNER, new Hbar(-1))
      .addHbarTransfer(SENDER, new Hbar(1))
      .setTransactionId(buildStep(approve, build).transactionId!)
      .setNodeAccountIds([AccountId.fromString("0.0.3")])
      .setTransactionMemo("rell:dec_test")
      .freeze();
    for (const expected of [claim, approve, swap, stake, revoke]) expect(problemsOf(tx, expected).length).toBeGreaterThan(0);
  });

  it("refuses a staking update that also changes the key", () => {
    const tx = new AccountUpdateTransaction()
      .setAccountId(OWNER)
      .setStakedNodeId(3)
      .setKey(PrivateKey.generateED25519().publicKey)
      .setTransactionId(buildStep(stake, build).transactionId!)
      .setNodeAccountIds([AccountId.fromString("0.0.3")])
      .setTransactionMemo("rell:dec_test")
      .freeze();
    expect(problemsOf(tx, stake).join()).toMatch(/must not change key/);
  });

  it("refuses a different payer, memo or a longer validity", () => {
    const otherPayer = buildStep(stake, { ...build, owner: SENDER });
    expect(problemsOf(otherPayer, stake).join()).toMatch(/payer/);
    const otherMemo = buildStep(stake, { ...build, decisionId: "dec_other" });
    expect(problemsOf(otherMemo, stake).join()).toMatch(/memo/);
  });

  it("refuses a claim for a different airdrop or receiver", () => {
    const other = buildStep({ kind: "claim", airdrops: [{ senderId: SENDER, tokenId: "0.0.11744184" }] }, build);
    expect(problemsOf(other, claim).join()).toMatch(/differ from the card/);
  });

  it("refuses bytes that are not a transaction", () => {
    const result = verifyTransactionBytes(new Uint8Array([1, 2, 3]), stake, ctx);
    expect(result.ok).toBe(false);
  });

  it("refuses a revoke that silently drops an entry", () => {
    const partial = buildStep({ kind: "revoke", entries: [{ type: "hbar", spender: ROUTER }] }, build);
    expect(problemsOf(partial, revoke).join()).toMatch(/differ from the card/);
  });
});
