import type { MouseEvent, ReactNode } from "react";
import type { FindingView } from "@/lib/finding-view";
import { Button } from "../button/button";
import { Motif } from "../motif/motif";
import { Tag } from "../tag/tag";
import styles from "./finding-row.module.css";

interface FindingRowProps {
  view: FindingView;
  selected: boolean;
  inspectorId: string;
  onWhy: (findingId: string, trigger: HTMLButtonElement) => void;
  actions?: ReactNode;
}

export function FindingRow({ view, selected, inspectorId, onWhy, actions }: FindingRowProps): ReactNode {
  function handleWhy(event: MouseEvent<HTMLButtonElement>): void {
    onWhy(view.id, event.currentTarget);
  }

  return (
    <li className={`${styles.row} ${selected ? styles.selected : ""}`}>
      <span className={styles.mark}>
        <Motif state={view.motif} width={40} />
      </span>
      <div className={styles.body}>
        <h3 className={styles.title}>{view.title}</h3>
        <p className={styles.line}>{view.line}</p>
        {view.note ? <p className={styles.note}>{view.note}</p> : null}
      </div>
      <p className={`${styles.value} tabular`}>{view.value}</p>
      <span className={styles.tag}>
        <Tag kind={view.verdict} />
      </span>
      <span className={styles.why}>
        {actions}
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
      </span>
    </li>
  );
}
