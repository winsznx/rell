import type { CheckResult } from "@rell/core";
import demoCheck from "@/data/saved-checks/testnet-0.0.11744099.json";

const NETWORKS = new Set(["testnet", "mainnet"]);
const VERDICTS = new Set(["do", "leave", "refused"]);

function isCheckResult(value: unknown): value is CheckResult {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record["accountId"] === "string" &&
    typeof record["checkedAt"] === "string" &&
    typeof record["network"] === "string" &&
    NETWORKS.has(record["network"]) &&
    Array.isArray(record["findings"]) &&
    record["findings"].every(
      (finding: unknown) =>
        typeof finding === "object" && finding !== null && VERDICTS.has(String((finding as Record<string, unknown>)["verdict"])),
    )
  );
}

/** The real saved check shown on the landing page (PRD 9.13), read from a scan of the demo account. */
export function landingCheck(): CheckResult {
  if (!isCheckResult(demoCheck)) throw new Error("Saved check file does not match CheckResult");
  return demoCheck;
}
