import { appendFileSync, chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrivateKey } from "@hiero-ledger/sdk";

const envPath = resolve(import.meta.dirname, "../../.env");
const role = (process.argv[2] ?? "OWNER").toUpperCase();
const keyName = `${role}_KEY`;

if (!existsSync(envPath)) {
  writeFileSync(envPath, "NETWORK=testnet\n", { mode: 0o600 });
}

const existing = readFileSync(envPath, "utf8");
const present = existing.match(new RegExp(`^${keyName}=(.+)$`, "m"));

const key = present?.[1] ? PrivateKey.fromStringECDSA(present[1]) : PrivateKey.generateECDSA();
if (!present?.[1]) {
  appendFileSync(envPath, `${keyName}=${key.toStringRaw()}\n`);
}
chmodSync(envPath, 0o600);

console.log(`${role} key ${present?.[1] ? "already in" : "written to"} .env (ECDSA secp256k1)`);
console.log(`${role} EVM address: 0x${key.publicKey.toEvmAddress()}`);
