import type { ReactNode } from "react";
import styles from "./app-shell.module.css";

export function Wordmark(): ReactNode {
  return (
    <span className={styles.wordmark}>
      <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true" className={styles.wordmarkMark}>
        <rect x="0" y="2.25" width="13" height="2" fill="currentColor" />
        <rect x="14" y="0" width="6.5" height="6.5" fill="currentColor" />
        <rect x="0" y="10" width="22" height="2" fill="currentColor" />
      </svg>
      Rell
    </span>
  );
}
