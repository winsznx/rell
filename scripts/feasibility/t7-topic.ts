import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { KeyList, TopicCreateTransaction, TopicId, TopicMessageSubmitTransaction } from "@hiero-ledger/sdk";
import { formatUnits, hashscanTx, loadAccount, mirror, requireEnv, waitForMirrorTx } from "./lib.ts";

const envPath = resolve(import.meta.dirname, "../../.env");

interface TopicMessages {
  messages: { sequence_number: number; message: string; payer_account_id: string }[];
}

async function main(): Promise<void> {
  const scout = await loadAccount("SCOUT");
  const checker = await loadAccount("CHECKER");

  let topicId = process.env.HCS_TOPIC_ID ? TopicId.fromString(requireEnv("HCS_TOPIC_ID")) : null;
  if (!topicId) {
    const submitKey = new KeyList([scout.key.publicKey, checker.key.publicKey], 1);
    const tx = await new TopicCreateTransaction()
      .setSubmitKey(submitKey)
      .setTopicMemo("Rell audit trail (Hedera testnet)")
      .setTransactionMemo("rell:setup-topic")
      .execute(scout.client);
    const receipt = await tx.getReceipt(scout.client);
    if (!receipt.topicId) throw new Error("Topic create returned no topic ID");
    topicId = receipt.topicId;
    appendFileSync(envPath, `HCS_TOPIC_ID=${topicId}\n`);
    const record = await waitForMirrorTx(tx.transactionId.toString());
    console.log(`T7 topic ${topicId} created with no admin key, submit key 1-of-2 Scout/Checker. Fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR ${hashscanTx(tx.transactionId.toString())}`);
  }

  const payload = JSON.stringify({ v: 1, t: "feasibility", note: "T7 test record", at: new Date().toISOString() });
  const submit = await new TopicMessageSubmitTransaction().setTopicId(topicId).setMessage(payload).execute(scout.client);
  const submitReceipt = await submit.getReceipt(scout.client);
  const record = await waitForMirrorTx(submit.transactionId.toString());
  const sequence = Number(submitReceipt.topicSequenceNumber);
  console.log(`  submitted sequence ${sequence}, fee ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR`);

  await new Promise((r) => setTimeout(r, 5_000));
  const read = await mirror<TopicMessages>(`/api/v1/topics/${topicId}/messages?sequencenumber=${sequence}`);
  const message = read.messages[0];
  if (!message) throw new Error("T7 failed: message not readable from the mirror node");
  console.log(`  mirror node returns: ${Buffer.from(message.message, "base64").toString("utf8")} (payer ${message.payer_account_id})`);
  console.log("T7 PASS");
  scout.client.close();
  checker.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
