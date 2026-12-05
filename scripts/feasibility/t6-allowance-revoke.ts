import { AccountAllowanceApproveTransaction, Hbar, TokenDissociateTransaction } from "@hiero-ledger/sdk";
import { TESTNET, balances, formatUnits, hashscanTx, loadAccount, mirror, waitForMirrorTx } from "./lib.ts";

interface CryptoAllowances {
  allowances: { spender: string; amount: number }[];
}

async function routerHbarAllowance(owner: string): Promise<bigint> {
  const body = await mirror<CryptoAllowances>(`/api/v1/accounts/${owner}/allowances/crypto?spender.id=${TESTNET.routerV1}`);
  return BigInt(body.allowances[0]?.amount ?? 0);
}

async function main(): Promise<void> {
  const owner = await loadAccount("DEMO_OWNER");
  const id = owner.accountId.toString();

  for (const [label, hbar] of [["approve 1 HBAR", 1], ["revoke (approve 0)", 0]] as const) {
    const tx = await new AccountAllowanceApproveTransaction()
      .approveHbarAllowance(owner.accountId, TESTNET.routerV1, new Hbar(hbar))
      .setTransactionMemo(`rell:feasibility-t6-${hbar === 0 ? "revoke" : "approve"}`)
      .execute(owner.client);
    const txId = tx.transactionId.toString();
    await tx.getReceipt(owner.client);
    const record = await waitForMirrorTx(txId);
    await new Promise((r) => setTimeout(r, 4_000));
    const reads = await routerHbarAllowance(id);
    console.log(`T6 ${label}: ${record.result}, allowance list reads ${formatUnits(reads, 8)} HBAR, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(txId)}`);
    if (record.result !== "SUCCESS" || reads !== BigInt(hbar) * 100_000_000n) throw new Error("T6 failed its pass condition");
  }
  console.log("T6 PASS");

  const held = (await balances(owner.accountId)).token(TESTNET.sauce);
  if (held === 0n && process.argv.includes("--dissociate-sauce")) {
    const tx = await new TokenDissociateTransaction()
      .setAccountId(owner.accountId)
      .setTokenIds([TESTNET.sauce])
      .setTransactionMemo("rell:setup-dissociate")
      .execute(owner.client);
    const txId = tx.transactionId.toString();
    await tx.getReceipt(owner.client);
    const record = await waitForMirrorTx(txId);
    console.log(`Dissociate SAUCE so the demo airdrop stays pending: ${record.result}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(txId)}`);
  }
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
