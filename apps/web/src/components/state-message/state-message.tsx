import type { ReactNode } from "react";
import styles from "./state-message.module.css";

interface StateMessageProps {
  text: string;
  tone?: "neutral" | "loading" | "problem";
  asHeading?: boolean;
  children?: ReactNode;
}

export function StateMessage({ text, tone = "neutral", asHeading = false, children }: StateMessageProps): ReactNode {
  const Text = asHeading ? "h1" : "p";
  return (
    <div className={styles.state} role={tone === "problem" ? "alert" : "status"} aria-live="polite">
      {tone === "loading" ? <span className={styles.progress} aria-hidden="true" /> : null}
      {tone === "problem" ? <span className={styles.problemMark} aria-hidden="true" /> : null}
      <Text className={styles.text}>{text}</Text>
      {children ? <div className={styles.actions}>{children}</div> : null}
    </div>
  );
}
