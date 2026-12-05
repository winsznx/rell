import type { CheckResult } from "@rell/core";
import type { ReactNode } from "react";
import { COPY } from "@/lib/copy";
import type { FindingView } from "@/lib/finding-view";
import { reviewHref } from "@/lib/review-href";
import { ButtonLink } from "../button/button";
import { FindingRow } from "../finding-row/finding-row";
import styles from "./landing.module.css";

interface CheckingCardsProps {
  check: CheckResult;
  views: FindingView[];
}

function viewsOfKind(check: CheckResult, views: FindingView[], kind: "airdrop" | "allowance"): FindingView[] {
  const ids = new Set(check.findings.filter((finding) => finding.kind === kind).map((finding) => finding.id));
  return views.filter((view) => ids.has(view.id));
}

/** Airdrops and approvals only: nothing can be staked in this build, so idle HBAR makes no promise here. */
export function CheckingCards({ check, views }: CheckingCardsProps): ReactNode {
  const airdrops = viewsOfKind(check, views, "airdrop").slice(0, 2);
  const approval = viewsOfKind(check, views, "allowance").find((view) => view.verdict === "do") ?? null;
  const revokable = approval !== null && !check.readOnly;

  return (
    <section className={styles.section} aria-labelledby="cards-title">
      <h2 id="cards-title" className={styles.h2}>
        Two things worth checking
      </h2>
      <div className={styles.cards}>
        <article className={styles.card}>
          <h3 className={styles.cardTitle}>Claim the few worth claiming</h3>
          <p className={styles.cardBody}>Sees the price, the fee and the lure before you touch it.</p>
          <div className={styles.innerPanel}>
            <ul className={styles.innerList}>
              {airdrops.map((view) => (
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
            {approval !== null ? (
              <>
                <ul className={styles.innerList}>
                  <FindingRow view={approval} selected={false} compact />
                </ul>
                {revokable ? (
                  <ButtonLink href={reviewHref(check.accountId, approval.id, check.network)} variant="secondary" size="compact">
                    Revoke
                  </ButtonLink>
                ) : null}
              </>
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
