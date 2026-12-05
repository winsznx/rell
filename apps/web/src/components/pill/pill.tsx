import type { ReactNode } from "react";
import styles from "./pill.module.css";

interface PillProps {
  children: ReactNode;
  tone?: "neutral" | "warning";
}

export function Pill({ children, tone = "neutral" }: PillProps): ReactNode {
  return <span className={`${styles.pill} ${styles[tone]}`}>{children}</span>;
}
