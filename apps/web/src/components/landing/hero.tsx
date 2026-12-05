import type { ReactNode } from "react";
import { ButtonLink } from "../button/button";
import { CheckForm } from "../check-form/check-form";
import { Pill } from "../pill/pill";
import styles from "./landing.module.css";

export function Hero(): ReactNode {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <Pill>✳ Checked · Explained · Signed by you</Pill>
      <h1 id="hero-title" className={styles.heroTitle}>
        Claim what&apos;s worth it. Close what&apos;s left open.
      </h1>
      <p className={styles.heroSub}>Rell reads your account, picks what&apos;s worth doing, and acts only after you sign.</p>
      <div id="check" className={styles.heroForm}>
        <CheckForm network="testnet" hideLabel hint="Read only. Nothing to connect." />
      </div>
      <ButtonLink href="#refusal" variant="secondary">
        See a refusal
      </ButtonLink>
    </section>
  );
}
