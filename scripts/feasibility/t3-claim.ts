import { PendingAirdropId, TokenClaimAirdropTransaction } from "@hiero-ledger/sdk";
import { TESTNET, balances, formatUnits, hashscanTx, loadAccount, mirror, waitForMirrorTx } from "./lib.ts";

const SAUCE_DECIMALS = 6;

interface PendingAirdrops {
  airdrops: { amount: number; sender_id: string; token_id: string }[];
}

async function main(): Promise<void> {
  const sender = await loadAccount("SENDER");
  const owner = await loadAccount("DEMO_OWNER");
  const pending = await mirror<PendingAirdrops>(`/api/v1/accounts/${owner.accountId}/airdrops/pending`);
  const item = pending.airdrops.find((a) => a.token_id === TESTNET.sauce.toString() && a.sender_id === sender.accountId.toString());
  if (!item) throw new Error("Nothing pending to claim. Run t2-airdrop first.");

  const before = await balances(owner.accountId);
  const tx = await new TokenClaimAirdropTransaction()
    .addPendingAirdropId(new PendingAirdropId({ senderId: sender.accountId, receiverId: owner.accountId, tokenId: TESTNET.sauce }))
    .setTransactionMemo("rell:feasibility-t3")
    .execute(owner.client);
  const txId = tx.transactionId.toString();
  const receipt = await tx.getReceipt(owner.client);
  const record = await waitForMirrorTx(txId);
  await new Promise((r) => setTimeout(r, 4_000));
  const after = await balances(owner.accountId);
  const left = await mirror<PendingAirdrops>(`/api/v1/accounts/${owner.accountId}/airdrops/pending`);
  const rise = after.token(TESTNET.sauce) - before.token(TESTNET.sauce);

  console.log(`T3 claim by ${owner.accountId}: ${receipt.status} (mirror ${record.result})`);
  console.log(`  SAUCE balance rose by ${formatUnits(rise, SAUCE_DECIMALS)} (expected ${formatUnits(BigInt(item.amount), SAUCE_DECIMALS)})`);
  console.log(`  pending items left: ${left.airdrops.length}`);
  console.log(`  fee charged ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR  ${hashscanTx(txId)}`);
  if (record.result !== "SUCCESS" || rise !== BigInt(item.amount) || left.airdrops.length !== 0) throw new Error("T3 failed its pass condition");
  console.log("T3 PASS");
  sender.client.close();
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
