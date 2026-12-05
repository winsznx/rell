import type { ReactNode } from "react";
import styles from "./landing.module.css";

const QUESTIONS = [
  { q: "Can Rell move my money?", a: "No. Nothing moves without a transaction you sign in your wallet." },
  { q: "Why not claim every airdrop?", a: "Claiming and selling costs about 3 HBAR. Most are worth less." },
  { q: "What is HBARX?", a: "Stader's token for staked HBAR. Its price against HBAR has grown, with no promise it will." },
  { q: "Is it audited?", a: "No. Rell is new. Start with small amounts." },
];

export function Faq(): ReactNode {
  return (
    <section className={`${styles.section} ${styles.faq}`} aria-labelledby="faq-title">
      <h2 id="faq-title" className={styles.h2}>
        Questions
      </h2>
      <div className={styles.faqList}>
        {QUESTIONS.map((item) => (
          <details key={item.q} className={styles.faqItem}>
            <summary className={styles.faqQuestion}>
              {item.q}
              <span className={styles.faqMark} aria-hidden="true" />
            </summary>
            <p className={styles.faqAnswer}>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
