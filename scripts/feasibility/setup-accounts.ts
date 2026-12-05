import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccountCreateTransaction, Hbar, PrivateKey } from "@hiero-ledger/sdk";
import { balances, hashscanTx, loadAccount, waitForMirrorTx } from "./lib.ts";

const envPath = resolve(import.meta.dirname, "../../.env");

interface NewAccount {
  role: string;
  initialHbar: number;
  maxAutoAssociations: number;
}

const ACCOUNTS: NewAccount[] = [
  { role: "DEMO_OWNER", initialHbar: 30, maxAutoAssociations: 0 },
  { role: "SCOUT", initialHbar: 3, maxAutoAssociations: 0 },
  { role: "CHECKER", initialHbar: 3, maxAutoAssociations: 0 },
];

function envHas(name: string): boolean {
  return new RegExp(`^${name}=.+$`, "m").test(readFileSync(envPath, "utf8"));
}

async function main(): Promise<void> {
  const funder = await loadAccount("OWNER");
  if (!envHas("SENDER_ACCOUNT_ID")) {
    const ownerKey = readFileSync(envPath, "utf8").match(/^OWNER_KEY=(.+)$/m)?.[1];
    if (!ownerKey) throw new Error("OWNER_KEY missing");
    appendFileSync(envPath, `SENDER_ACCOUNT_ID=${funder.accountId}\nSENDER_KEY=${ownerKey}\n`);
    console.log(`SENDER is the funded builder account ${funder.accountId}`);
  }

  for (const spec of ACCOUNTS) {
    if (envHas(`${spec.role}_ACCOUNT_ID`)) {
      console.log(`${spec.role} already exists, skipping`);
      continue;
    }
    const key = PrivateKey.generateECDSA();
    appendFileSync(envPath, `${spec.role}_KEY=${key.toStringRaw()}\n`);
    const tx = await new AccountCreateTransaction()
      .setECDSAKeyWithAlias(key)
      .setInitialBalance(new Hbar(spec.initialHbar))
      .setMaxAutomaticTokenAssociations(spec.maxAutoAssociations)
      .setTransactionMemo(`rell:setup-${spec.role.toLowerCase()}`)
      .execute(funder.client);
    const receipt = await tx.getReceipt(funder.client);
    const accountId = receipt.accountId?.toString();
    if (!accountId) throw new Error(`${spec.role} create returned no account ID`);
    appendFileSync(envPath, `${spec.role}_ACCOUNT_ID=${accountId}\n`);
    const record = await waitForMirrorTx(tx.transactionId.toString());
    console.log(
      `${spec.role} ${accountId} evm 0x${key.publicKey.toEvmAddress()} initial ${spec.initialHbar} HBAR, ` +
        `maxAutoAssoc ${spec.maxAutoAssociations}, fee ${Number(record.charged_tx_fee) / 1e8} HBAR ${hashscanTx(tx.transactionId.toString())}`,
    );
  }

  const left = await balances(funder.accountId);
  console.log(`Funder ${funder.accountId} balance now ${Number(left.tinybar) / 1e8} HBAR`);
  funder.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
