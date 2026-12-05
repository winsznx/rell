import type { ProofEntry, ProofResponse } from "@rell/core";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { RecordList } from "@/components/record-list/record-list";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { StatusWord } from "@/components/status-word/status-word";
import { COPY } from "@/lib/copy";
import { formatDateTimeUtc } from "@/lib/format";
import { hashscanTransactionUrl } from "@/lib/hashscan";
import { actionLabel, kindLabel } from "@/lib/labels";
import { fetchPublic } from "@/lib/public-api";
import styles from "./proof.module.css";

export const metadata: Metadata = { title: "Proof · Rell" };

function kindText(kind: string): string {
  const [findingKind = kind, action] = kind.split(":");
  const actionText = actionLabel(action ?? null);
  return actionText === null ? kindLabel(findingKind) : `${kindLabel(findingKind)}: ${actionText}`;
}

function total(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function Entry(entry: ProofEntry): { id: string; title: string; status: ReactNode; meta: ReactNode; links: ReactNode } {
  return {
    id: entry.txId,
    title: kindText(entry.kind),
    status: <StatusWord tone={entry.result === "SUCCESS" ? "good" : "bad"}>{entry.result === "SUCCESS" ? "Success" : entry.result}</StatusWord>,
    meta: (
      <>
        <span>{formatDateTimeUtc(entry.consensusAt)}</span>
        <span>{entry.byBuilder ? "By the builder" : "By others"}</span>
      </>
    ),
    links: (
      <a href={hashscanTransactionUrl(entry.network, entry.txId)} target="_blank" rel="noopener noreferrer">
        View on HashScan
      </a>
    ),
  };
}

export default async function ProofPage(): Promise<ReactNode> {
  const data = await fetchPublic<ProofResponse>("/api/proof");

  return (
    <PublicFrame>
      <Screen title="Proof" network={data?.network ?? "testnet"} readOnly={false} lead="Actions signed through Rell, read back from Hedera. The builder's own are counted apart.">
        {data === null ? <StateMessage text={COPY.sourceDown} tone="problem" /> : null}
        {data !== null ? (
          <dl className={styles.totals}>
            <div className={styles.total}>
              <dt>By the builder</dt>
              <dd className="tabular">{total(data.totals.builder)}</dd>
            </div>
            <div className={styles.total}>
              <dt>By others</dt>
              <dd className="tabular">{total(data.totals.others)}</dd>
            </div>
          </dl>
        ) : null}
        {data !== null && data.entries.length === 0 ? <StateMessage text={COPY.noRecords} /> : null}
        {data !== null && data.entries.length > 0 ? <RecordList label="Proof" rows={data.entries.map(Entry)} /> : null}
      </Screen>
    </PublicFrame>
  );
}
