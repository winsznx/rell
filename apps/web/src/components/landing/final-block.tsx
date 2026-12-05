import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "../button/button";
import styles from "./landing.module.css";

export function FinalBlock(): ReactNode {
  return (
    <section className={`${styles.section} ${styles.final}`} aria-labelledby="final-title">
      <h2 id="final-title" className={styles.h2}>
        Nothing idle. Nothing left open by accident.
      </h2>
      <p className={styles.finalLine}>Check an account in seconds. Sign only what you agree with.</p>
      <ButtonLink href="#check">Check my account</ButtonLink>
      <Link href="/limits" className={styles.textLink} prefetch={false}>
        See what Rell can&apos;t do
      </Link>
    </section>
  );
}
