import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import type { Network } from "@rell/core";

const envPath = resolve(import.meta.dirname, "../../../.env");
if (existsSync(envPath)) loadEnv({ path: envPath, quiet: true });

export interface Config {
  network: Network;
  port: number;
  databaseUrl: string;
  webOrigins: string[];
  sessionSecret: string;
  modelApiKey: string | null;
  scoutModel: string;
  checkerModel: string;
  modelDailyCalls: number;
  modelDailyCostUsd: number;
  hcsTopicId: string | null;
  scout: { accountId: string; key: string } | null;
  checker: { accountId: string; key: string } | null;
  /** PRD 22: disables building transactions, leaves the read-only check working. */
  killSwitch: boolean;
  /** Secure cookies everywhere except plain-http local development. */
  cookieSecure: boolean;
  /** Node every owner transaction is frozen for. */
  nodeAccountId: string;
}

function optional(name: string): string | null {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : null;
}

function required(name: string): string {
  const value = optional(name);
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function loadConfig(): Config {
  const network = (optional("NETWORK") ?? "testnet") as Network;
  if (network !== "testnet" && network !== "mainnet") throw new Error("NETWORK must be testnet or mainnet");
  const scoutId = optional("SCOUT_ACCOUNT_ID");
  const scoutKey = optional("SCOUT_KEY");
  const checkerId = optional("CHECKER_ACCOUNT_ID");
  const checkerKey = optional("CHECKER_KEY");
  return {
    network,
    port: Number(optional("PORT") ?? 8787),
    databaseUrl: required("DATABASE_URL"),
    webOrigins: (optional("WEB_ORIGINS") ?? "http://localhost:3000").split(",").map((s) => s.trim()),
    sessionSecret: optional("SESSION_SECRET") ?? "",
    modelApiKey: optional("OPENAI_API_KEY"),
    scoutModel: optional("SCOUT_MODEL") ?? "gpt-6-luna",
    checkerModel: optional("CHECKER_MODEL") ?? "gpt-6-luna",
    modelDailyCalls: Number(optional("MODEL_DAILY_CALL_LIMIT") ?? 300),
    modelDailyCostUsd: Number(optional("MODEL_DAILY_COST_LIMIT_USD") ?? 0.5),
    hcsTopicId: optional("HCS_TOPIC_ID"),
    scout: scoutId && scoutKey ? { accountId: scoutId, key: scoutKey } : null,
    checker: checkerId && checkerKey ? { accountId: checkerId, key: checkerKey } : null,
    killSwitch: optional("KILL_SWITCH") === "1",
    cookieSecure: optional("COOKIE_INSECURE") !== "1",
    nodeAccountId: optional("NODE_ACCOUNT_ID") ?? "0.0.3",
  };
}
