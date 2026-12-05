import { Hbar, TransferTransaction } from "@hiero-ledger/sdk";
import { formatUnits, hashscanTx, loadAccount, waitForMirrorTx } from "../feasibility/lib.ts";

/**
 * Moves testnet HBAR between the builder's own accounts (demo funding only, never part of Rell).
 *   pnpm exec tsx ops/transfer-hbar.ts <FROM_ROLE> <toAccountId> <hbar>
 */
async function main(): Promise<void> {
  const [fromRole, to, amount] = process.argv.slice(2);
  if (!fromRole || !to || !amount) throw new Error("Usage: transfer-hbar.ts <FROM_ROLE> <toAccountId> <hbar>");
  const from = await loadAccount(fromRole);
  const tx = await new TransferTransaction()
    .addHbarTransfer(from.accountId, new Hbar(-Number(amount)))
    .addHbarTransfer(to, new Hbar(Number(amount)))
    .setTransactionMemo("rell:builder-funding")
    .execute(from.client);
  await tx.getReceipt(from.client);
  const record = await waitForMirrorTx(tx.transactionId.toString());
  console.log(`${amount} HBAR ${from.accountId} -> ${to}: ${record.result}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(tx.transactionId.toString())}`);
  from.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
