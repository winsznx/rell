import type { ReactNode } from "react";
import styles from "./status-word.module.css";

export type StatusTone = "good" | "warn" | "bad" | "quiet";

/** A state word with a shaped mark, so state never rests on colour alone. */
export function StatusWord({ tone, children }: { tone: StatusTone; children: ReactNode }): ReactNode {
  return (
    <span className={`${styles.word} ${styles[tone]}`}>
      <span className={styles.mark} aria-hidden="true" />
      {children}
    </span>
  );
}
