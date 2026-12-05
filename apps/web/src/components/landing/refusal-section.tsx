import type { ReactNode } from "react";
import { RefusalCard } from "../refusal-card/refusal-card";
import styles from "./landing.module.css";

/** Measured starting values from PRD 9.2, to be re-run before submission. */
const SAMPLE = { accounts: 179, withAirdrops: 70, passing: 4, dates: "4 to 5 December 2026" } as const;

interface RefusalSectionProps {
  refusal: { title: string; text: string } | null;
}

export function RefusalSection({ refusal }: RefusalSectionProps): ReactNode {
  return (
    <section id="refusal" className={`${styles.section} ${styles.refusal}`} aria-labelledby="refusal-title">
      <div className={styles.refusalCopy}>
        <h2 id="refusal-title" className={styles.h2}>
          The best answer is often no.
        </h2>
        <p className={styles.refusalLine}>
          We checked {SAMPLE.accounts} active accounts. {SAMPLE.withAirdrops} had airdrops waiting. {SAMPLE.passing} items were
          worth selling.
        </p>
        <p className={styles.footnote}>
          Recently active accounts, {SAMPLE.dates}. Includes bots and services. Method on the Proof page.
        </p>
      </div>
      {refusal !== null ? (
        <div className={styles.refusalCard}>
          <RefusalCard title={refusal.title} text={refusal.text} />
        </div>
      ) : null}
    </section>
  );
}
