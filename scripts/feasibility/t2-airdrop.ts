import { TokenAirdropTransaction } from "@hiero-ledger/sdk";
import { TESTNET, formatUnits, hashscanTx, loadAccount, mirror, waitForMirrorTx } from "./lib.ts";

const SAUCE_DECIMALS = 6;

interface PendingAirdrops {
  airdrops: { amount: number; receiver_id: string; sender_id: string; token_id: string; serial_number: number | null }[];
}

async function main(): Promise<void> {
  const amount = BigInt(process.argv[2] ?? "100000000");
  const sender = await loadAccount("SENDER");
  const owner = await loadAccount("DEMO_OWNER");

  const tx = await new TokenAirdropTransaction()
    .addTokenTransfer(TESTNET.sauce, sender.accountId, -amount)
    .addTokenTransfer(TESTNET.sauce, owner.accountId, amount)
    .setTransactionMemo("rell:feasibility-t2")
    .execute(sender.client);
  const txId = tx.transactionId.toString();
  const receipt = await tx.getReceipt(sender.client);
  const record = await waitForMirrorTx(txId);
  console.log(`T2 airdrop ${formatUnits(amount, SAUCE_DECIMALS)} SAUCE ${sender.accountId} -> ${owner.accountId}: ${receipt.status}`);
  console.log(`  fee charged ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR  ${hashscanTx(txId)}`);

  await new Promise((r) => setTimeout(r, 4_000));
  const pending = await mirror<PendingAirdrops>(`/api/v1/accounts/${owner.accountId}/airdrops/pending`);
  const match = pending.airdrops.find((a) => a.token_id === TESTNET.sauce.toString() && a.sender_id === sender.accountId.toString());
  if (!match) throw new Error("T2 failed: airdrop not in the pending list (was the token already associated?)");
  console.log(`  pending list shows ${formatUnits(BigInt(match.amount), SAUCE_DECIMALS)} SAUCE from ${match.sender_id}`);
  console.log("T2 PASS");
  sender.client.close();
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
