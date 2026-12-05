import { PrivateKey, Transaction } from "@hiero-ledger/sdk";
import { describe, expect, it } from "vitest";
import { buildStep } from "../src/builders.ts";
import { attachOwnerSignature, signMessageLikeWallet, signTransactionLikeWallet, verifyMessageSignature } from "../src/signatures.ts";

const ctx = { owner: "0.0.11744099", ownerEvm: "0xdc6ca87c540d150f48cb5d7dea5420a94b2e1aeb", decisionId: "dec_sig", nodeAccountId: "0.0.3", validStartSeconds: 1_796_468_000 };

describe("owner signatures (T-F2-1, AC10.2)", () => {
  it.each([["ED25519", PrivateKey.generateED25519()], ["ECDSA", PrivateKey.generateECDSA()]])("verifies a %s sign-in message", (_, key) => {
    // #given
    const message = "Rell sign-in\nAccount: 0.0.11744099\nNonce: abc";
    // #when
    const map = signMessageLikeWallet(message, key);
    // #then
    expect(verifyMessageSignature(message, map, key.publicKey)).toBe(true);
  });

  it("rejects a message signature from another key", () => {
    // #given
    const message = "Rell sign-in";
    const map = signMessageLikeWallet(message, PrivateKey.generateECDSA());
    // #then
    expect(verifyMessageSignature(message, map, PrivateKey.generateECDSA().publicKey)).toBe(false);
  });

  it("attaches a signature that covers the exact body", () => {
    // #given
    const key = PrivateKey.generateECDSA();
    const bytes = buildStep({ kind: "stake", nodeId: 3 }, ctx).toBytes();
    const map = signTransactionLikeWallet(bytes, key);
    const tx = Transaction.fromBytes(bytes);
    // #when
    const ok = attachOwnerSignature(tx, map, key.publicKey);
    // #then
    expect(ok).toBe(true);
  });

  it("refuses a signature made over a different body", () => {
    // #given
    const key = PrivateKey.generateECDSA();
    const signedOther = signTransactionLikeWallet(buildStep({ kind: "stake", nodeId: 4 }, ctx).toBytes(), key);
    const tx = Transaction.fromBytes(buildStep({ kind: "stake", nodeId: 3 }, ctx).toBytes());
    // #when
    const ok = attachOwnerSignature(tx, signedOther, key.publicKey);
    // #then
    expect(ok).toBe(false);
  });
});
