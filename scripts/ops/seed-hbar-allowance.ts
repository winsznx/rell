import { AccountAllowanceApproveTransaction, Hbar } from "@hiero-ledger/sdk";
import { TESTNET, formatUnits, hashscanTx, loadAccount, waitForMirrorTx } from "../feasibility/lib.ts";

/** Seeds a disclosed HBAR allowance on the builder's demo account so the revoke flow has a real finding. */
async function main(): Promise<void> {
  const hbar = Number(process.argv[2] ?? "5");
  const owner = await loadAccount("DEMO_OWNER");
  const tx = await new AccountAllowanceApproveTransaction()
    .approveHbarAllowance(owner.accountId, TESTNET.routerV1, new Hbar(hbar))
    .setTransactionMemo("rell:seed-allowance (builder seeded)")
    .execute(owner.client);
  await tx.getReceipt(owner.client);
  const record = await waitForMirrorTx(tx.transactionId.toString());
  console.log(`Seeded ${hbar} HBAR allowance to router ${TESTNET.routerV1}: ${record.result}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(tx.transactionId.toString())}`);
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
