import type { DAppConnector } from "@hashgraph/hedera-wallet-connect";

/** WalletConnect project ID. Unset means the wallet flow is shown as unavailable, never faked. */
export const WALLET_PROJECT_ID = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? "";

export const REQUIRED_CHAIN = "hedera:testnet";

const SIGN_MESSAGE = "hedera_signMessage";
const SIGN_TRANSACTION = "hedera_signTransaction";
const SIGN_AND_EXECUTE = "hedera_signAndExecuteTransaction";
const METHODS = [SIGN_MESSAGE, SIGN_TRANSACTION, SIGN_AND_EXECUTE];

export type SigningPath = "sign_then_submit" | "wallet_executes";

export interface WalletSession {
  accountId: string;
  chains: string[];
  methods: string[];
}

export function walletConfigured(): boolean {
  return WALLET_PROJECT_ID.length > 0;
}

let connectorPromise: Promise<DAppConnector> | null = null;

async function createConnector(): Promise<DAppConnector> {
  const [{ DAppConnector: Connector, HederaChainId, HederaSessionEvent }, { LedgerId }] = await Promise.all([
    import("@hashgraph/hedera-wallet-connect"),
    import("@hiero-ledger/sdk"),
  ]);
  const origin = window.location.origin;
  const connector = new Connector(
    { name: "Rell", description: "Rell checks your Hedera account, picks what's worth doing, and does it once you approve.", url: origin, icons: [`${origin}/icon.svg`] },
    LedgerId.TESTNET,
    WALLET_PROJECT_ID,
    METHODS,
    [HederaSessionEvent.ChainChanged, HederaSessionEvent.AccountsChanged],
    [HederaChainId.Testnet],
  );
  await connector.init({ logger: "error" });
  return connector;
}

/** One connector per page load; WalletConnect restores an existing pairing from local storage. */
export function getConnector(): Promise<DAppConnector> {
  if (!walletConfigured()) return Promise.reject(new Error("Wallet connection is not configured"));
  connectorPromise ??= createConnector().catch((cause: unknown) => {
    connectorPromise = null;
    throw cause;
  });
  return connectorPromise;
}

export function sessionOf(connector: DAppConnector): WalletSession | null {
  const signer = connector.signers[0];
  if (signer === undefined) return null;
  const session = connector.walletConnectClient?.session.get(signer.topic);
  const hedera = session?.namespaces["hedera"];
  return {
    accountId: signer.getAccountId().toString(),
    chains: hedera?.chains ?? hedera?.accounts.map((account) => account.split(":").slice(0, 2).join(":")) ?? [],
    methods: hedera?.methods ?? [],
  };
}

export function onRequiredNetwork(session: WalletSession): boolean {
  return session.chains.includes(REQUIRED_CHAIN);
}

export function canSignMessages(session: WalletSession): boolean {
  return session.methods.includes(SIGN_MESSAGE);
}

/** PRD 14.2: prefer sign-then-submit; fall back to the wallet executing when that is all it offers. */
export function signingPathOf(session: WalletSession): SigningPath | null {
  if (session.methods.includes(SIGN_TRANSACTION)) return "sign_then_submit";
  if (session.methods.includes(SIGN_AND_EXECUTE)) return "wallet_executes";
  return null;
}

export async function connectWallet(): Promise<WalletSession> {
  const connector = await getConnector();
  await connector.openModal(undefined, true);
  const session = sessionOf(connector);
  if (session === null) throw new Error("The wallet connected without an account");
  return session;
}

export async function disconnectWallet(): Promise<void> {
  const connector = await getConnector();
  await connector.disconnectAll();
}

function signerId(accountId: string): string {
  return `${REQUIRED_CHAIN}:${accountId}`;
}

export async function signMessage(accountId: string, message: string): Promise<string> {
  const connector = await getConnector();
  const response: unknown = await connector.signMessage({ signerAccountId: signerId(accountId), message });
  return signatureMapOf(response);
}

/**
 * The library types say `{ result: { signatureMap } }`, but WalletConnect resolves with the
 * result itself (`{ signatureMap }`), which is what the library's own signer code reads.
 */
function signatureMapOf(response: unknown): string {
  if (response && typeof response === "object") {
    const direct = (response as { signatureMap?: unknown }).signatureMap;
    if (typeof direct === "string" && direct.length > 0) return direct;
    const wrapped = (response as { result?: { signatureMap?: unknown } }).result?.signatureMap;
    if (typeof wrapped === "string" && wrapped.length > 0) return wrapped;
  }
  throw new WalletError("The wallet answered without a signature.");
}

export class WalletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WalletError";
  }
}

/**
 * Passes the frozen transaction object, the library's supported path, and returns the signed
 * transaction as base64. The server checks the body is byte-for-byte the one it built.
 */
export async function signTransactionBytes(accountId: string, bytes: Uint8Array): Promise<{ signedTransaction: string }> {
  const [connector, { Transaction }] = await Promise.all([getConnector(), import("@hiero-ledger/sdk")]);
  const transaction = Transaction.fromBytes(bytes);
  const response: unknown = await connector.signTransaction({ signerAccountId: signerId(accountId), transactionBody: transaction });
  if (response instanceof Transaction) return { signedTransaction: bytesToBase64(response.toBytes()) };
  if (response && typeof response === "object" && "toBytes" in response && typeof (response as { toBytes: unknown }).toBytes === "function") {
    return { signedTransaction: bytesToBase64((response as { toBytes: () => Uint8Array }).toBytes()) };
  }
  throw new WalletError("The wallet answered without a signed transaction.");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function signAndExecuteBytes(accountId: string, bytes: Uint8Array): Promise<void> {
  const [connector, wc, { Transaction }] = await Promise.all([getConnector(), import("@hashgraph/hedera-wallet-connect"), import("@hiero-ledger/sdk")]);
  const transaction = Transaction.fromBytes(bytes);
  await connector.signAndExecuteTransaction({ signerAccountId: signerId(accountId), transactionList: wc.transactionToBase64String(transaction) });
}

/** WalletConnect reports a user rejection with code 5000 or a "rejected" message. */
export function isWalletRejection(cause: unknown): boolean {
  if (typeof cause !== "object" || cause === null) return false;
  const code = "code" in cause ? cause.code : undefined;
  const message = "message" in cause && typeof cause.message === "string" ? cause.message : "";
  return code === 5000 || code === 4001 || /reject|denied|declined/i.test(message);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
