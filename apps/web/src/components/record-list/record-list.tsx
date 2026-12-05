import type { ReactNode } from "react";
import styles from "./record-list.module.css";

export interface RecordRow {
  id: string;
  title: ReactNode;
  status: ReactNode;
  meta: ReactNode;
  links?: ReactNode;
  anchor?: string;
}

/** A ruled list that reads like a record: what, its state, when, and where to verify it. */
export function RecordList({ rows, label }: { rows: RecordRow[]; label: string }): ReactNode {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map((row) => (
        <li key={row.id} id={row.anchor} className={styles.row}>
          <div className={styles.title}>{row.title}</div>
          <div className={styles.status}>{row.status}</div>
          <div className={styles.meta}>{row.meta}</div>
          {row.links ? <div className={styles.links}>{row.links}</div> : null}
        </li>
      ))}
    </ul>
  );
}
