import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccountId, Client, KeyList, PrivateKey, TopicCreateTransaction } from "@hiero-ledger/sdk";
import { HcsWriter, type AgentName, computeUaid, identityInput } from "@rell/hedera";
import { requireEnv } from "../feasibility/lib.ts";

/**
 * Creates the production audit topic (no admin key, submit key 1-of-2 Scout/Checker) and
 * publishes both agents' HCS-14 identities as its first records (PRD 17.3, 17.4, AC15.1).
 */
const envPath = resolve(import.meta.dirname, "../../.env");

async function main(): Promise<void> {
  const network = "testnet" as const;
  const agents = (["scout", "checker"] as AgentName[]).map((name) => ({
    name,
    accountId: requireEnv(`${name.toUpperCase()}_ACCOUNT_ID`),
    key: PrivateKey.fromStringECDSA(requireEnv(`${name.toUpperCase()}_KEY`)),
  }));
  const [scout, checker] = agents;
  if (!scout || !checker) throw new Error("Scout and Checker accounts are required");

  let topicId = process.env.HCS_TOPIC_ID;
  if (!topicId) {
    const client = Client.forTestnet().setOperator(AccountId.fromString(scout.accountId), scout.key);
    const tx = await new TopicCreateTransaction()
      .setSubmitKey(new KeyList([scout.key.publicKey, checker.key.publicKey], 1))
      .setTopicMemo("Rell audit trail (Hedera testnet)")
      .setTransactionMemo("rell:setup-audit-topic")
      .execute(client);
    const receipt = await tx.getReceipt(client);
    topicId = receipt.topicId?.toString();
    if (!topicId) throw new Error("Topic create returned no topic ID");
    appendFileSync(envPath, `HCS_TOPIC_ID=${topicId}\n`);
    console.log(`Audit topic ${topicId} created, no admin key. https://hashscan.io/testnet/topic/${topicId}`);
    client.close();
  }

  const writer = new HcsWriter(network, topicId, agents);
  for (const agent of agents) {
    const input = identityInput(agent.name, agent.accountId, network);
    const uaid = await computeUaid(input);
    const submitted = await writer.submit(agent.name, {
      v: 1,
      t: "identity",
      net: network,
      d: null,
      agent: uaid,
      acct: null,
      kind: null,
      action: null,
      asset: null,
      amt: null,
      min: null,
      rules: [],
      code: null,
      why: null,
      in: null,
      x402: null,
      tx: null,
      extra: { registry: input.registry, name: input.name, version: input.version, protocol: input.protocol, nativeId: input.nativeId, skills: "[]" },
      at: new Date().toISOString(),
    });
    console.log(`${agent.name} identity at sequence ${submitted.sequence}: ${uaid}`);
  }
  writer.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
