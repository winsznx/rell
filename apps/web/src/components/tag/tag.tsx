import type { ReactNode } from "react";
import styles from "./tag.module.css";

export type TagKind = "do" | "leave" | "refused" | "done";

const WORD: Record<TagKind, string> = {
  do: "Do",
  leave: "Leave",
  refused: "Refused",
  done: "Done",
};

export function Tag({ kind }: { kind: TagKind }): ReactNode {
  return (
    <span className={`${styles.tag} ${styles[kind]}`}>
      <span className={styles.glyph} aria-hidden="true" />
      {WORD[kind]}
    </span>
  );
}
