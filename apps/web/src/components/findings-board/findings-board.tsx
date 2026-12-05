"use client";

import type { Verdict } from "@rell/core";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import type { FindingView } from "@/lib/finding-view";
import { FindingGroup } from "../finding-group/finding-group";
import { FindingRow } from "../finding-row/finding-row";
import { Inspector } from "../inspector/inspector";
import styles from "./findings-board.module.css";

export interface BoardItem {
  id: string;
  view: FindingView;
  group: Verdict;
  actions?: ReactNode;
}

const GROUPS: { verdict: Verdict; label: "Do" | "Leave" | "Refused" }[] = [
  { verdict: "do", label: "Do" },
  { verdict: "leave", label: "Leave" },
  { verdict: "refused", label: "Refused" },
];

const INSPECTOR_ID = "finding-inspector";

interface FindingsBoardProps {
  items: BoardItem[];
  header: ReactNode;
  footer?: ReactNode;
}

/** Ruled rows grouped Do, Leave, Refused, with Refused collapsed and a 360px inspector on Why (PRD 9.14). */
export function FindingsBoard({ items, header, footer }: FindingsBoardProps): ReactNode {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const selected = selectedId === null ? null : (items.find((item) => item.id === selectedId)?.view ?? null);

  function handleWhy(itemId: string, trigger: HTMLButtonElement): void {
    triggerRef.current = trigger;
    setSelectedId((current) => (current === itemId ? null : itemId));
  }

  function handleClose(): void {
    setSelectedId(null);
    triggerRef.current?.focus();
  }

  return (
    <div className={styles.layout} data-inspector={selected !== null}>
      <div className={styles.page}>
        {header}
        <div className={styles.groups}>
          {GROUPS.map(({ verdict, label }) => {
            const group = items.filter((item) => item.group === verdict);
            if (group.length === 0) return null;
            return (
              <FindingGroup key={verdict} label={label} count={group.length} collapsible={verdict === "refused"}>
                {group.map((item) => (
                  <FindingRow
                    key={item.id}
                    view={{ ...item.view, id: item.id }}
                    selected={item.id === selectedId}
                    inspectorId={INSPECTOR_ID}
                    onWhy={handleWhy}
                    actions={item.actions}
                  />
                ))}
              </FindingGroup>
            );
          })}
        </div>
        {footer}
      </div>
      <Inspector id={INSPECTOR_ID} view={selected} onClose={handleClose} />
    </div>
  );
}
