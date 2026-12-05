import { REFUSAL_FOOTER } from "@rell/core";
import type { ReactNode } from "react";
import { Tag } from "../tag/tag";
import styles from "./refusal-card.module.css";

interface RefusalCardProps {
  text: string;
  title?: string;
}

export function RefusalCard({ text, title }: RefusalCardProps): ReactNode {
  return (
    <section className={styles.card} aria-label={title ? `${title}, refused` : "Refused"}>
      <div className={styles.head}>
        <Tag kind="refused" />
        {title ? <span className={styles.title}>{title}</span> : null}
      </div>
      <p className={styles.text}>{text}</p>
      <p className={styles.footer}>{REFUSAL_FOOTER}</p>
    </section>
  );
}
