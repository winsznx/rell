import type { CheckResult } from "@rell/core";
import type { ReactNode } from "react";
import { checkHref } from "@/lib/account-id";
import type { FindingView } from "@/lib/finding-view";
import { formatDateUtc } from "@/lib/format";
import { ButtonLink } from "../button/button";
import { FindingRow } from "../finding-row/finding-row";
import { Motif } from "../motif/motif";
import styles from "./landing.module.css";

const ACTIONS = ["Check", "Decide", "Sign", "Verify"] as const;

interface AccountCardProps {
  check: CheckResult;
  views: FindingView[];
}

export function AccountCard({ check, views }: AccountCardProps): ReactNode {
  const worth = views.filter((view) => view.verdict === "do").length;
  const lines = [views.find((view) => view.verdict === "do"), views.find((view) => view.verdict !== "do")].filter(
    (view): view is FindingView => view !== undefined,
  );

  return (
    <article className={styles.accountCard} aria-label={`Saved check of ${check.accountId}`}>
      <header className={styles.accountHead}>
        <span className={`${styles.accountId} mono`}>{check.accountId}</span>
        <span className={styles.accountDate}>Saved check, {formatDateUtc(check.checkedAt)}</span>
      </header>
      <div className={styles.readout}>
        <span className={`${styles.readoutFigure} tabular`}>{worth}</span>
        <span className={styles.readoutLabel}>{worth === 1 ? "thing worth doing" : "things worth doing"}</span>
      </div>
      <div className={styles.motifLines}>
        {lines.map((view) => (
          <Motif key={view.id} state={view.motif} width={240} labelled />
        ))}
      </div>
      <ul className={styles.roundActions} aria-label="How Rell works">
        {ACTIONS.map((action, index) => (
          <li key={action} className={styles.roundAction}>
            <span className={`${styles.roundDot} tabular`} aria-hidden="true">
              {index + 1}
            </span>
            {action}
          </li>
        ))}
      </ul>
      <ul className={styles.cardRows}>
        {views.slice(0, 3).map((view) => (
          <FindingRow key={view.id} view={view} selected={false} compact />
        ))}
      </ul>
      <footer className={styles.cardFoot}>
        <ButtonLink href={checkHref(check.accountId, check.network)} size="compact">
          Review the plan
        </ButtonLink>
        <span className={styles.cardFootNote}>Nothing moves until you sign</span>
      </footer>
    </article>
  );
}
