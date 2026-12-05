import type { CheckResult } from "@rell/core";
import type { ReactNode } from "react";
import { checkHref } from "@/lib/account-id";
import { COPY } from "@/lib/copy";
import type { FindingView } from "@/lib/finding-view";
import { hbarAbout } from "@/lib/format";
import { ButtonLink } from "../button/button";
import { FindingRow } from "../finding-row/finding-row";
import styles from "./landing.module.css";

interface ThreeCardsProps {
  check: CheckResult;
  views: FindingView[];
}

function idleNumbers(check: CheckResult): { reserve: string; idle: string } | null {
  for (const finding of check.findings) {
    if (finding.data.kind === "idle_hbar") {
      return { reserve: `${hbarAbout(finding.data.reserveTinybar)} HBAR`, idle: `${hbarAbout(finding.data.idleTinybar)} HBAR` };
    }
  }
  return null;
}

export function ThreeCards({ check, views }: ThreeCardsProps): ReactNode {
  const idle = idleNumbers(check);
  const airdropRows = views.filter((view) => check.findings.some((finding) => finding.id === view.id && finding.kind === "airdrop")).slice(0, 2);
  const hasApprovals = check.findings.some((finding) => finding.kind === "allowance");
  const appHref = checkHref(check.accountId, check.network);

  return (
    <section className={styles.section} aria-labelledby="cards-title">
      <h2 id="cards-title" className={styles.h2}>
        Three things worth checking
      </h2>
      <div className={styles.cards}>
        <article className={styles.card}>
          <h3 className={styles.cardTitle}>Put spare HBAR to work</h3>
          <p className={styles.cardBody}>Keep what you spend. Stake the rest.</p>
          <div className={styles.innerPanel}>
            {idle !== null ? (
              <dl className={styles.innerRows}>
                <div className={styles.innerRow}>
                  <dt>Stays free</dt>
                  <dd className="tabular">{idle.reserve}</dd>
                </div>
                <div className={styles.innerRow}>
                  <dt>Isn&apos;t earning</dt>
                  <dd className="tabular">{idle.idle}</dd>
                </div>
              </dl>
            ) : null}
            <ButtonLink href={appHref} size="compact">
              Stake
            </ButtonLink>
          </div>
          <p className={styles.cardFooter}>Past growth is not a promise</p>
        </article>

        <article className={`${styles.card} ${styles.cardLifted}`}>
          <h3 className={styles.cardTitle}>Claim the few worth claiming</h3>
          <p className={styles.cardBody}>Sees the price, the fee and the lure before you touch it.</p>
          <div className={styles.innerPanel}>
            <ul className={styles.innerList}>
              {airdropRows.map((view) => (
                <FindingRow key={view.id} view={view} selected={false} compact />
              ))}
            </ul>
          </div>
          <p className={styles.cardFooter}>Most get left alone</p>
        </article>

        <article className={styles.card}>
          <h3 className={styles.cardTitle}>Shut doors you forgot</h3>
          <p className={styles.cardBody}>See who can still take your tokens, and revoke.</p>
          <div className={styles.innerPanel}>
            {hasApprovals ? (
              <ButtonLink href={appHref} variant="secondary" size="compact">
                Revoke
              </ButtonLink>
            ) : (
              <p className={styles.innerEmpty}>{COPY.noApprovals}</p>
            )}
          </div>
          <p className={styles.cardFooter}>One signature, up to 20 entries</p>
        </article>
      </div>
    </section>
  );
}
