import type { CSSProperties, ReactNode } from "react";
import type { MotifState } from "@/lib/finding-view";
import styles from "./motif.module.css";

const LABEL: Record<MotifState, string> = {
  open: "Still open",
  closed: "Closed",
  working: "Put to work",
  left: "Left alone",
};

interface MotifProps {
  state: MotifState;
  width?: number;
  labelled?: boolean;
}

const HEIGHT = 12;
const SQUARE = 7;
const STROKE = 2;

/**
 * One account line (PRD 9.12). Solid ink ending in an open square is still open,
 * a red square is closed, an accent run is put to work, dashed grey is left alone.
 */
export function Motif({ state, width = 48, labelled = false }: MotifProps): ReactNode {
  const mid = HEIGHT / 2;
  const split = Math.round(width * 0.45);
  const inkWidth = { open: width - SQUARE - 1, closed: Math.round(width * 0.6), working: split, left: 0 }[state];
  const squareX = state === "closed" ? inkWidth : width - SQUARE - 0.5;
  const accentWidth = state === "working" ? width - split : 0;

  const ink: CSSProperties = { width: inkWidth };
  const accent: CSSProperties = { width: accentWidth };
  const square: CSSProperties = { transform: `translateX(${squareX}px)` };

  return (
    <svg
      className={styles.motif}
      width={width}
      height={HEIGHT}
      viewBox={`0 0 ${width} ${HEIGHT}`}
      data-state={state}
      {...(labelled ? { role: "img", "aria-label": LABEL[state] } : { "aria-hidden": true })}
    >
      <line className={styles.dashed} x1={0} x2={width} y1={mid} y2={mid} strokeWidth={STROKE} />
      <rect className={styles.ink} x={0} y={mid - STROKE / 2} height={STROKE} style={ink} />
      <rect className={styles.accent} x={split} y={mid - 1.25} height={2.5} style={accent} />
      <rect className={styles.square} x={0} y={mid - SQUARE / 2} width={SQUARE} height={SQUARE} style={square} />
    </svg>
  );
}
