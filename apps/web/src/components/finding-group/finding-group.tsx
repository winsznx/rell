"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";
import styles from "./finding-group.module.css";

interface FindingGroupProps {
  label: "Do" | "Leave" | "Refused";
  count: number;
  collapsible?: boolean;
  children: ReactNode;
}

export function FindingGroup({ label, count, collapsible = false, children }: FindingGroupProps): ReactNode {
  const [open, setOpen] = useState(!collapsible);
  const listId = useId();

  return (
    <section className={styles.group} aria-label={`${label}, ${count}`}>
      {collapsible ? (
        <h2 className={styles.heading}>
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((value) => !value)}
          >
            <span className={styles.chevron} data-open={open} aria-hidden="true" />
            {label}
            <span className={`${styles.count} tabular`}>{count}</span>
          </button>
        </h2>
      ) : (
        <h2 className={styles.heading}>
          <span className={styles.static}>
            {label}
            <span className={`${styles.count} tabular`}>{count}</span>
          </span>
        </h2>
      )}
      <ul id={listId} className={styles.list} hidden={!open}>
        {children}
      </ul>
    </section>
  );
}
