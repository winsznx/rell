import type { CheckResult } from "@rell/core";
import type { ReactNode } from "react";
import { checkHref } from "@/lib/account-id";
import { COPY } from "@/lib/copy";
import type { FindingView } from "@/lib/finding-view";
import { ButtonLink } from "../button/button";
import { FindingRow } from "../finding-row/finding-row";
import styles from "./landing.module.css";

interface ThreeCardsProps {
  check: CheckResult;
  views: FindingView[];
}

interface IdleState {
  line: string;
  stakeHref: string | null;
}

function idleState(check: CheckResult, views: FindingView[]): IdleState | null {
  const finding = check.findings.find((entry) => entry.kind === "native_stake" || entry.kind === "idle_hbar");
  const view = finding === undefined ? undefined : views.find((entry) => entry.id === finding.id);
  if (finding === undefined || view === undefined) return null;
  const stakeable = !check.readOnly && finding.candidates.some((candidate) => candidate.code === "native_stake");
  const query = check.network === "testnet" ? "" : `?network=${check.network}`;
  return {
    line: view.line,
    stakeHref: stakeable ? `/a/${encodeURIComponent(check.accountId)}/review/${encodeURIComponent(finding.id)}${query}` : null,
  };
}

export function ThreeCards({ check, views }: ThreeCardsProps): ReactNode {
  const idle = idleState(check, views);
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
          {idle !== null ? (
            <div className={styles.innerPanel}>
              <p className={styles.innerLine}>{idle.line}</p>
              {idle.stakeHref !== null ? (
                <ButtonLink href={idle.stakeHref} size="compact">
                  Stake
                </ButtonLink>
              ) : null}
            </div>
          ) : null}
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
