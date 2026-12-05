import type { ReactNode } from "react";
import type { ApproveView } from "@/lib/approve-view";
import { Button, ButtonLink } from "../button/button";
import { NetworkBadge } from "../network-badge/network-badge";
import { Pill } from "../pill/pill";
import { RefusalCard } from "../refusal-card/refusal-card";
import { RunRecord } from "../run-record/run-record";
import { Stepper } from "../stepper/stepper";
import styles from "./approve-sheet.module.css";

interface ApproveSheetProps {
  view: ApproveView;
  cancelHref: string;
  onSign?: () => void;
  walletNote?: ReactNode;
}

const SIGNABLE = new Set<ApproveView["state"]>(["ready"]);

export function ApproveSheet({ view, cancelHref, onSign, walletNote }: ApproveSheetProps): ReactNode {
  const showSign = !view.readOnly && SIGNABLE.has(view.state);
  const signDisabled = onSign === undefined || view.preview;

  return (
    <article className={styles.sheet} aria-labelledby="approve-title">
      <header className={styles.header}>
        <div className={styles.badges}>
          <NetworkBadge network={view.network} readOnly={view.readOnly} />
          {view.preview ? <Pill tone="warning">Preview of what you would sign</Pill> : null}
        </div>
        <h1 id="approve-title" className={styles.title}>
          {view.title}
        </h1>
      </header>

      {view.trade ? (
        <div className={styles.trade}>
          <div className={`${styles.tradeCard} ${styles.give}`}>
            <span className={styles.tradeLabel}>You give</span>
            <span className={`${styles.tradeValue} tabular`}>{view.trade.give}</span>
          </div>
          <div className={`${styles.tradeCard} ${styles.get}`}>
            <span className={styles.tradeLabel}>You get at least</span>
            <span className={`${styles.tradeValue} tabular`}>{view.trade.getAtLeast}</span>
          </div>
        </div>
      ) : null}
      {view.summary ? <p className={styles.summary}>{view.summary}</p> : null}

      <dl className={styles.rows}>
        {view.fee !== null ? (
          <div className={styles.row}>
            <dt>Fee about</dt>
            <dd className="tabular">{view.fee} HBAR</dd>
          </div>
        ) : null}
        {view.contract ? (
          <div className={styles.row}>
            <dt>Contract</dt>
            <dd>
              {view.contract.name}
              {view.contract.id ? <span className={`${styles.contractId} mono`}> {view.contract.id}</span> : null}
            </dd>
          </div>
        ) : null}
        {view.withinLimits ? (
          <div className={styles.row}>
            <dt>Within your limits</dt>
            <dd>
              <span className={styles.check} aria-label="Yes" role="img" />
            </dd>
          </div>
        ) : null}
      </dl>

      {view.steps.length > 0 ? <Stepper steps={view.steps} currentIndex={view.currentIndex} /> : null}

      {view.refusalText ? <RefusalCard text={view.refusalText} /> : null}

      {view.status ? (
        <p className={styles.status} data-tone={view.status.tone} role="status" aria-live="polite">
          <span className={styles.statusMark} aria-hidden="true" />
          {view.status.text}
        </p>
      ) : null}

      {view.record.length > 0 ? <RunRecord entries={view.record} /> : null}

      {view.signingNote ? <p className={styles.meta}>{view.signingNote}</p> : null}
      {walletNote ? <div className={styles.meta}>{walletNote}</div> : null}

      <footer className={styles.footer}>
        {view.hashscanUrl ? (
          <ButtonLink href={view.hashscanUrl} external variant="secondary" block>
            View on HashScan
          </ButtonLink>
        ) : null}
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
        {showSign ? (
          <>
            <div className={styles.pair}>
              <Button block onClick={onSign} disabled={signDisabled}>
                Sign in wallet
              </Button>
              <ButtonLink href={cancelHref} variant="secondary" block>
                Cancel
              </ButtonLink>
            </div>
            <p className={styles.under}>Your wallet should show the same contract and amounts.</p>
          </>
        ) : (
          <ButtonLink href={cancelHref} variant="secondary" block>
            Cancel
          </ButtonLink>
        )}
      </footer>
    </article>
  );
}
