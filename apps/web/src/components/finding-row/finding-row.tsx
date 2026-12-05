import type { MouseEvent, ReactNode } from "react";
import type { FindingView } from "@/lib/finding-view";
import { Button } from "../button/button";
import { Motif } from "../motif/motif";
import { Tag } from "../tag/tag";
import styles from "./finding-row.module.css";

interface FindingRowProps {
  view: FindingView;
  selected: boolean;
  inspectorId?: string;
  onWhy?: (findingId: string, trigger: HTMLButtonElement) => void;
  actions?: ReactNode;
  compact?: boolean;
}

export function FindingRow({ view, selected, inspectorId, onWhy, actions, compact = false }: FindingRowProps): ReactNode {
  function handleWhy(event: MouseEvent<HTMLButtonElement>): void {
    onWhy?.(view.id, event.currentTarget);
  }

  return (
    <li className={`${styles.row} ${selected ? styles.selected : ""} ${compact ? styles.compact : ""}`}>
      <span className={styles.mark}>
        <Motif state={view.motif} width={40} />
      </span>
      <div className={styles.body}>
        <h3 className={styles.title}>{view.title}</h3>
        {view.line ? <p className={styles.line}>{view.line}</p> : null}
        {view.note ? <p className={styles.note}>{view.note}</p> : null}
      </div>
      <p className={`${styles.value} tabular`}>{view.value}</p>
      <span className={styles.tag}>
        <Tag kind={view.verdict} />
      </span>
      {onWhy || actions ? (
        <span className={styles.why}>
          {actions}
          {onWhy ? (
            <Button
              variant="secondary"
              size="compact"
              onClick={handleWhy}
              aria-expanded={selected}
              aria-controls={inspectorId}
              aria-label={`Why: ${view.title}`}
            >
              Why
            </Button>
          ) : null}
        </span>
      ) : null}
    </li>
  );
}
