import type { ReactNode } from "react";
import styles from "./run-record.module.css";

export type RunTone = "done" | "current" | "failed" | "idle";

export interface RunEntry {
  id: string;
  label: string;
  result: string;
  time: string | null;
  tone: RunTone;
}

interface RunRecordProps {
  entries: RunEntry[];
  label?: string;
}

export function RunRecord({ entries, label = "Run record" }: RunRecordProps): ReactNode {
  return (
    <ol className={styles.record} aria-label={label} aria-live="polite">
      {entries.map((entry) => (
        <li key={entry.id} className={styles.entry} data-tone={entry.tone}>
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.label}>{entry.label}</span>
          <span className={styles.result}>{entry.result}</span>
          {entry.time ? <time className={`${styles.time} mono tabular`}>{entry.time}</time> : null}
        </li>
      ))}
    </ol>
  );
}
