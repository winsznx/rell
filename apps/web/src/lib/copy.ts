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
  publicTrail: "Rell writes its decisions to a public Hedera topic. Anyone can link executed actions to your account.",
  modelDown: "Couldn't reason just now, so nothing is proposed. Findings below still stand.",
  walletUnconfigured: "Wallet connection isn't set up here yet. Checking an account still works.",
  waitingForWallet: "Waiting for your wallet",
  noRecords: "No records yet.",
} as const;

export function accountNotFound(accountId: string, network: Network): string {
  return `No account ${accountId} on ${network}.`;
}

export function weighing(count: number): string {
  return `Weighing ${count} findings`;
}
