import type { AuditResponse, AuditRow } from "@rell/core";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { StatusWord } from "@/components/status-word/status-word";
import { COPY } from "@/lib/copy";
import { formatDateTimeUtc } from "@/lib/format";
import { hashscanTopicUrl } from "@/lib/hashscan";
import { fetchPublic } from "@/lib/public-api";
import styles from "./audit.module.css";

export const metadata: Metadata = { title: "Audit trail · Rell" };

const TYPE_LABEL: Record<AuditRow["type"], string> = {
  identity: "Identity",
  limits: "Limits",
  proposed: "Proposed",
  refused: "Refused",
  vetoed: "Vetoed",
  withdrawn: "Withdrawn",
  approved: "Approved",
  declined: "Declined",
  submitted: "Submitted",
  executed: "Executed",
  failed: "Failed",
  expired: "Expired",
  paid_data: "Paid data",
  unknown: "Unknown",
};

function text(payload: AuditRow["payload"], key: string): string | null {
  const value = payload?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function subjectOf(row: AuditRow): string {
  const parts = [text(row.payload, "kind"), text(row.payload, "action")].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(", ") : TYPE_LABEL[row.type];
}

function Verification({ row }: { row: AuditRow }): ReactNode {
  if (row.verified === true) return <StatusWord tone="good">Verified</StatusWord>;
  if (row.verified === false) return <StatusWord tone="bad">Failed{row.problem ? `: ${row.problem}` : ""}</StatusWord>;
  return <StatusWord tone="quiet">Not checked</StatusWord>;
}

function Banner({ audit }: { audit: AuditResponse }): ReactNode {
  const verification = audit.verification;
  if (verification === null) return null;
  if (verification.passed) {
    return (
      <p className={styles.banner} data-tone="good" role="status">
        <span className={styles.bannerMark} aria-hidden="true" />
        Verification passed. {verification.checked} records checked against Hedera.
      </p>
    );
  }
  const first = verification.failures[0];
  return (
    <p className={styles.banner} data-tone="bad" role="alert">
      <span className={styles.bannerMark} aria-hidden="true" />
      Verification failed{first ? ` at record ${first.sequence}: ${first.problem}` : ""}.
    </p>
  );
}

export default async function AuditPage(): Promise<ReactNode> {
  const audit = await fetchPublic<AuditResponse>("/api/audit");
  const rows = audit?.rows.toSorted((a, b) => b.sequence - a.sequence) ?? [];

  return (
    <PublicFrame>
      <Screen
        title="Audit trail"
        network={audit?.network ?? "testnet"}
        readOnly={false}
        {...(audit?.topicId
          ? {
              meta: (
                <a href={hashscanTopicUrl(audit.network, audit.topicId)} target="_blank" rel="noopener noreferrer" className={styles.topic}>
                  Topic <span className="mono">{audit.topicId}</span>
                </a>
              ),
            }
          : {})}
      >
        {audit === null ? <StateMessage text={COPY.sourceDown} tone="problem" /> : null}
        {audit !== null ? <Banner audit={audit} /> : null}
        {audit !== null && rows.length === 0 ? <StateMessage text={COPY.noRecords} /> : null}
        {rows.length > 0 ? (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Sequence</th>
                <th scope="col">Time</th>
                <th scope="col">Kind</th>
                <th scope="col">Subject</th>
                <th scope="col">Verification</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.sequence} id={`seq-${row.sequence}`}>
                  <td data-label="Sequence" className="mono tabular">
                    #{row.sequence}
                  </td>
                  <td data-label="Time">{formatDateTimeUtc(row.consensusAt)}</td>
                  <td data-label="Kind">{TYPE_LABEL[row.type]}</td>
                  <td data-label="Subject">
                    <span>{subjectOf(row)}</span>
                    {row.decisionId ? <span className={`${styles.decision} mono`}>{row.decisionId}</span> : null}
                  </td>
                  <td data-label="Verification">
                    <Verification row={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Screen>
    </PublicFrame>
  );
}
