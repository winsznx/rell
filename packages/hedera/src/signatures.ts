import { type PrivateKey, PublicKey, type Transaction } from "@hiero-ledger/sdk";
import { decodeTransaction } from "@rell/verify";
import { proto } from "@hiero-ledger/proto";

/** HIP-820 message prefix, as implemented by @hashgraph/hedera-wallet-connect. */
export function prefixMessageToSign(message: string): string {
  return `\x19Hedera Signed Message:\n${message.length}${message}`;
}

export function publicKeyFromMirror(key: { _type: string; key: string } | null): PublicKey | null {
  if (!key) return null;
  if (key._type === "ED25519") return PublicKey.fromStringED25519(key.key);
  if (key._type === "ECDSA_SECP256K1") return PublicKey.fromStringECDSA(key.key);
  return null;
}

interface SigPair {
  prefix: Uint8Array;
  signature: Uint8Array;
}

export function decodeSignatureMap(base64: string): SigPair[] {
  const map = proto.SignatureMap.decode(Buffer.from(base64, "base64"));
  const pairs: SigPair[] = [];
  for (const pair of map.sigPair ?? []) {
    const signature = pair.ed25519 ?? pair.ECDSASecp256k1;
    if (signature && signature.length > 0) pairs.push({ prefix: pair.pubKeyPrefix ?? new Uint8Array(), signature });
  }
  return pairs;
}

export function encodeSignatureMap(publicKey: PublicKey, signature: Uint8Array): string {
  const isEd = publicKey.type === "ED25519";
  const pair = isEd ? { pubKeyPrefix: publicKey.toBytesRaw(), ed25519: signature } : { pubKeyPrefix: publicKey.toBytesRaw(), ECDSASecp256k1: signature };
  return Buffer.from(proto.SignatureMap.encode({ sigPair: [pair] }).finish()).toString("base64");
}

/** Verifies a hedera_signMessage result against the account key read from the mirror node (AC2.1). */
export function verifyMessageSignature(message: string, base64Map: string, publicKey: PublicKey): boolean {
  const bytes = Buffer.from(prefixMessageToSign(message));
  return decodeSignatureMap(base64Map).some((pair) => publicKey.verify(bytes, pair.signature));
}

/**
 * Checks that the owner's signature covers exactly the body Rell built, then attaches it
 * (AC10.2). Returns false and leaves the transaction unsigned if no signature verifies.
 */
export function attachOwnerSignature(tx: Transaction, base64Map: string, publicKey: PublicKey): boolean {
  const bodies = tx.signableNodeBodyBytesList;
  if (bodies.length !== 1) return false;
  const [only] = bodies;
  if (!only) return false;
  const match = decodeSignatureMap(base64Map).find((pair) => publicKey.verify(only.signableTransactionBodyBytes, pair.signature));
  if (!match) return false;
  tx.addSignature(publicKey, match.signature);
  return true;
}

/** Test signer for scripts and end-to-end tests: signs the way a wallet does, with a local key. */
export function signMessageLikeWallet(message: string, key: PrivateKey): string {
  return encodeSignatureMap(key.publicKey, key.sign(Buffer.from(prefixMessageToSign(message))));
}

export function signTransactionLikeWallet(bytes: Uint8Array, key: PrivateKey): string {
  const tx = decodeTransaction(bytes);
  const [only] = tx.signableNodeBodyBytesList;
  if (!only) throw new Error("No body to sign");
  return encodeSignatureMap(key.publicKey, key.sign(only.signableTransactionBodyBytes));
}

/**
 * Wallets that sign a Transaction object return the signed transaction, not a signature map.
 * Extracts the signature map of its single body as base64, and that body, so the caller can
 * compare the body with the one it built before trusting any signature (AC10.2).
 */
export function signatureMapFromSignedTransaction(base64: string): { signatureMap: string; bodyBytes: Uint8Array } {
  const list = proto.TransactionList.decode(Buffer.from(base64, "base64"));
  const first = list.transactionList?.[0];
  if (!first?.signedTransactionBytes) throw new Error("Signed transaction has no body");
  const signed = proto.SignedTransaction.decode(first.signedTransactionBytes);
  if (!signed.bodyBytes || !signed.sigMap) throw new Error("Signed transaction has no signatures");
  return { signatureMap: Buffer.from(proto.SignatureMap.encode(signed.sigMap).finish()).toString("base64"), bodyBytes: signed.bodyBytes };
}
