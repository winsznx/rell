"use client";

import type { ActivityRow, AuthSession, DecisionState } from "@rell/core";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/button/button";
import { MeFrame } from "@/components/me-frame/me-frame";
import { RecordList } from "@/components/record-list/record-list";
import type { RecordRow } from "@/components/record-list/record-list";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { StatusWord } from "@/components/status-word/status-word";
import type { StatusTone } from "@/components/status-word/status-word";
import { getActivity } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { formatDateTimeUtc } from "@/lib/format";
import { hashscanTransactionUrl } from "@/lib/hashscan";
import { approveHref } from "@/lib/inbox-view";
import { actionLabel, KIND_LABEL, STATE_LABEL } from "@/lib/labels";
import { useResource } from "@/lib/use-resource";

const TONE: Partial<Record<DecisionState, StatusTone>> = {
  done: "good",
  failed: "bad",
  partial: "warn",
  refused: "bad",
  vetoed: "bad",
  withdrawn: "quiet",
  declined: "quiet",
};

const RECEIPT = new Set<DecisionState>(["done", "failed", "partial"]);

function toRecord(row: ActivityRow, network: AuthSession["network"]): RecordRow {
  const action = actionLabel(row.action);
  return {
    id: row.decisionId,
    title: action === null ? KIND_LABEL[row.kind] : `${KIND_LABEL[row.kind]}: ${action}`,
    status: <StatusWord tone={TONE[row.state] ?? "quiet"}>{STATE_LABEL[row.state]}</StatusWord>,
    meta: (
      <>
        <span>{formatDateTimeUtc(row.at)}</span>
        {row.hcsSequences.length > 0 ? (
          <span>
            Audit records{" "}
            {row.hcsSequences.map((sequence, index) => (
              <span key={sequence}>
                {index > 0 ? ", " : ""}
                <Link href={`/audit#seq-${sequence}`} prefetch={false}>
                  #{sequence}
                </Link>
              </span>
            ))}
          </span>
        ) : null}
      </>
    ),
    links: (
      <>
        {RECEIPT.has(row.state) ? (
          <Link href={approveHref(row.decisionId)} prefetch={false}>
            Receipt
          </Link>
        ) : null}
        {row.txIds.map((txId) => (
          <a key={txId} href={hashscanTransactionUrl(network, txId)} target="_blank" rel="noopener noreferrer">
            View on HashScan
          </a>
        ))}
      </>
    ),
  };
}

function Activity({ session }: { session: AuthSession }): ReactNode {
  const { resource, reload } = useResource(getActivity);
  return (
    <Screen title="Activity" network={session.network}>
      {resource.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" /> : null}
      {resource.status === "down" ? (
        <StateMessage text={COPY.sourceDown} tone="problem">
          <div>
            <Button variant="secondary" onClick={reload}>
              {COPY.checkAgain}
            </Button>
          </div>
        </StateMessage>
      ) : null}
      {resource.status === "ready" && resource.data.rows.length === 0 ? <StateMessage text={COPY.noRecords} /> : null}
      {resource.status === "ready" && resource.data.rows.length > 0 ? (
        <RecordList label="Activity" rows={resource.data.rows.map((row) => toRecord(row, session.network))} />
      ) : null}
    </Screen>
  );
}

export function ActivityScreen(): ReactNode {
  return <MeFrame active="activity">{(session) => <Activity session={session} />}</MeFrame>;
}
