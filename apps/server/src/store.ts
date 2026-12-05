import { randomUUID } from "node:crypto";
import type { CheckResult } from "@rell/core";
import { type Database, scans } from "@rell/db";
import { hashInputs } from "@rell/hedera";

export class Store {
  constructor(readonly db: Database) {}

  async recordScan(result: CheckResult, durationMs: number): Promise<string> {
    const id = `scan_${randomUUID()}`;
    await this.db.insert(scans).values({
      id,
      accountId: result.accountId,
      network: result.network,
      facts: result,
      sources: result.sources,
      inputsHash: hashInputs(result.findings.map((f) => f.inputs)),
      durationMs,
    });
    return id;
  }
}
