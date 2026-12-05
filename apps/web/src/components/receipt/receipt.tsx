import type { ReactNode } from "react";
import type { ReceiptView } from "@/lib/receipt-view";
import { Button, ButtonLink } from "../button/button";
import { NetworkBadge } from "../network-badge/network-badge";
import { RunRecord } from "../run-record/run-record";
import styles from "./receipt.module.css";

interface ReceiptProps {
  view: ReceiptView;
  backHref: string;
}

export function Receipt({ view, backHref }: ReceiptProps): ReactNode {
  return (
    <article className={styles.receipt} aria-labelledby="receipt-title">
      <header className={styles.header}>
        <NetworkBadge network={view.network} readOnly={view.network === "mainnet"} />
        <h1 id="receipt-title" className={styles.title}>
          {view.title}
        </h1>
      </header>

      <div className={styles.verdict} data-verdict={view.verdict} role="status">
        <span className={styles.verdictMark} aria-hidden="true" />
        <span className={styles.verdictWord}>{view.verdictText}</span>
        <span className={styles.verdictText}>{view.statusText}</span>
      </div>

      {view.rows.length > 0 ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Item</span>
              </th>
              <th scope="col">Before</th>
              <th scope="col">After</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td className="tabular">{row.before}</td>
                <td className="tabular">{row.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {view.fee !== null ? (
        <p className={styles.fee}>
          <span>Fee charged</span>
          <span className="tabular">{view.fee} HBAR</span>
        </p>
      ) : null}

      {view.record.length > 0 ? <RunRecord entries={view.record} /> : null}

      <footer className={styles.footer}>
        {view.partialActions ? (
          <div className={styles.pair}>
            <Button block disabled>
              Retry sale
            </Button>
            <Button variant="secondary" block disabled>
              Remove approval
            </Button>
          </div>
        ) : null}
        {view.hashscanUrl ? (
          <ButtonLink href={view.hashscanUrl} external block>
            View on HashScan
          </ButtonLink>
        ) : null}
        <ButtonLink href={backHref} variant="secondary" block>
          Back to findings
        </ButtonLink>
      </footer>
    </article>
  );
}
