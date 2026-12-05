import type { CheckResult } from "@rell/core";
import type { ReactNode } from "react";
import type { FindingView } from "@/lib/finding-view";
import { Tag } from "../tag/tag";
import { AccountCard } from "./account-card";
import styles from "./landing.module.css";

interface HeroStageProps {
  check: CheckResult;
  views: FindingView[];
  lureName: string | null;
}

export function HeroStage({ check, views, lureName }: HeroStageProps): ReactNode {
  const sources = Object.values(check.sources);
  const read = sources.filter((state) => state === "ok").length;
  const worth = views.find((view) => view.verdict === "do");

  return (
    <section className={styles.stage} aria-label="A saved check">
      <div className={styles.stageLeft}>
        <div className={styles.floatStack}>
          {lureName !== null ? (
            <div className={styles.floatCard}>
              <Tag kind="refused" />
              <p className={styles.floatTitle}>Lure airdrop refused</p>
              <p className={styles.floatMeta}>{lureName}</p>
            </div>
          ) : null}
          {worth !== undefined ? (
            <div className={styles.floatCard}>
              <Tag kind="do" />
              <p className={styles.floatTitle}>{worth.title}</p>
              {worth.value ? <p className={`${styles.floatMeta} tabular`}>{worth.value}</p> : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className={styles.stageRight}>
        <AccountCard check={check} views={views} />
        <div className={styles.meter}>
          <span className={styles.meterLabel}>Read back from Hedera</span>
          <span className={styles.meterTrack} aria-hidden="true">
            <span className={styles.meterFill} style={{ width: `${sources.length === 0 ? 0 : (read / sources.length) * 100}%` }} />
          </span>
          <span className={`${styles.meterValue} tabular`}>
            {read} of {sources.length} sources read
          </span>
        </div>
      </div>
    </section>
  );
}
