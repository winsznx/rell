import type { ReactNode } from "react";
import styles from "./landing.module.css";

const PARTNERS = ["Hedera", "SaucerSwap", "Stader"];

export function PartnerStrip(): ReactNode {
  return (
    <section className={styles.partners} aria-label="Partners">
      <p className={styles.partnerLine}>Reads Hedera. Sells on SaucerSwap.</p>
      <ul className={styles.partnerNames}>
        {PARTNERS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </section>
  );
}
