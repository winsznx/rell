import { TokenDissociateTransaction } from "@hiero-ledger/sdk";
import { formatUnits, hashscanTx, loadAccount, waitForMirrorTx } from "../feasibility/lib.ts";

/**
 * Dissociates a token the demo account no longer holds, so the next airdrop of it stays pending.
 *   pnpm exec tsx ops/dissociate.ts <ROLE> <tokenId>
 */
async function main(): Promise<void> {
  const [role, tokenId] = process.argv.slice(2);
  if (!role || !tokenId) throw new Error("Usage: dissociate.ts <ROLE> <tokenId>");
  const account = await loadAccount(role);
  const tx = await new TokenDissociateTransaction().setAccountId(account.accountId).setTokenIds([tokenId]).setTransactionMemo("rell:builder-reseed").execute(account.client);
  await tx.getReceipt(account.client);
  const record = await waitForMirrorTx(tx.transactionId.toString());
  console.log(`Dissociated ${tokenId} from ${account.accountId}: ${record.result}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(tx.transactionId.toString())}`);
  account.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
