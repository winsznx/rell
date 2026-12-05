import { type Network } from "@rell/core";
import { MirrorClient, verifyAudit } from "@rell/hedera";

/**
 * Verifies a Rell audit topic with no keys, from the public mirror node only.
 *   pnpm verify:audit --topic 0.0.11744440 [--network testnet]
 */
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const topic = arg("topic") ?? process.env.HCS_TOPIC_ID;
  const network = (arg("network") ?? "testnet") as Network;
  if (!topic || !/^0\.0\.\d+$/.test(topic)) throw new Error("Usage: pnpm verify:audit --topic 0.0.x [--network testnet|mainnet]");
  const report = await verifyAudit(new MirrorClient(network), topic);
  console.log(`Topic ${report.topicId} on Hedera ${report.network}: ${report.checked} records, ${report.executed} executed transactions checked against the ledger`);
  for (const note of report.notes) console.log(`  note: ${note}`);
  for (const failure of report.failures) console.log(`  FAIL sequence ${failure.sequence}: ${failure.problem}`);
  console.log(report.passed ? "PASS" : `FAIL (${report.failures.length})`);
  process.exit(report.passed ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(2);
});
