import type { Network } from "@rell/core";

export const COPY = {
  checkLoading: "Reading your account",
  nothingFound: "All clear. No airdrops waiting, spare HBAR working, nothing risky open.",
  invalidAccount: "Use an account ID like 0.0.1234567.",
  sourceDown: "Can't reach Hedera's public data. Nothing changed.",
  noAirdrops: "No airdrops waiting.",
  noApprovals: "No open approvals.",
  connectToAct: "Connect to act",
  checkAgain: "Check again",
  connectWallet: "Connect your wallet",
  connect: "Connect",
} as const;

export function accountNotFound(accountId: string, network: Network): string {
  return `No account ${accountId} on ${network}.`;
}
