import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { TokenAirdropTransaction, TokenCreateTransaction, TokenSupplyType, TokenType } from "@hiero-ledger/sdk";
import { formatUnits, hashscanTx, loadAccount, waitForMirrorTx } from "./lib.ts";

/**
 * Seeds the refusal demo from PRD 25.1: a test token with one lookalike letter and a
 * domain that cannot resolve, tiny supply, sent only to the builder's own demo account.
 * Never send this token, or anything like it, to anyone else.
 */
const envPath = resolve(import.meta.dirname, "../../.env");

async function main(): Promise<void> {
  const sender = await loadAccount("SENDER");
  const owner = await loadAccount("DEMO_OWNER");

  let tokenId = process.env.LURE_TOKEN_ID;
  if (!tokenId) {
    const create = await new TokenCreateTransaction()
      .setTokenName("Test Rewɑrd")
      .setTokenSymbol("TRWD")
      .setTokenMemo("Clɑim at https://example.invalid (Rell test token)")
      .setTokenType(TokenType.FungibleCommon)
      .setDecimals(0)
      .setInitialSupply(10)
      .setSupplyType(TokenSupplyType.Finite)
      .setMaxSupply(10)
      .setTreasuryAccountId(sender.accountId)
      .setTransactionMemo("rell:seed-lure-token")
      .execute(sender.client);
    const receipt = await create.getReceipt(sender.client);
    tokenId = receipt.tokenId?.toString();
    if (!tokenId) throw new Error("Token create returned no token ID");
    appendFileSync(envPath, `LURE_TOKEN_ID=${tokenId}\n`);
    const record = await waitForMirrorTx(create.transactionId.toString());
    console.log(`Lure test token ${tokenId} created, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(create.transactionId.toString())}`);
  }

  const airdrop = await new TokenAirdropTransaction()
    .addTokenTransfer(tokenId, sender.accountId, -1)
    .addTokenTransfer(tokenId, owner.accountId, 1)
    .setTransactionMemo("rell:seed-lure-airdrop")
    .execute(sender.client);
  await airdrop.getReceipt(sender.client);
  const record = await waitForMirrorTx(airdrop.transactionId.toString());
  console.log(`Airdropped 1 unit to the builder's demo account ${owner.accountId}: ${record.result}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(airdrop.transactionId.toString())}`);
  sender.client.close();
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
