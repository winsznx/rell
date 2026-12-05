"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { AuditSummary } from "@/lib/audit-summary";
import { Pill } from "../pill/pill";
import styles from "./landing.module.css";

interface RunStep {
  number: string;
  title: string;
  line: string;
  figure: string | null;
  label: string;
}

function stepsFor(audit: AuditSummary): RunStep[] {
  const last: Pick<RunStep, "figure" | "label"> =
    audit.state === "verified"
      ? { figure: "100%", label: "of decisions and refusals written to the audit topic" }
      : audit.state === "counted"
        ? audit.records === 0
          ? { figure: null, label: "No records yet." }
          : { figure: String(audit.records), label: "records written to the audit topic" }
        : { figure: null, label: "Hedera's record decides whether it worked." };
  return [
    { number: "01", title: "Check any account", line: "Airdrops, idle HBAR and approvals in one read.", figure: "0", label: "keys or sign-ins needed to look" },
    { number: "02", title: "Two agents decide", line: "One proposes. A second can veto.", figure: "2", label: "must agree before you're asked" },
    { number: "03", title: "You sign", line: "The wallet shows the same contract and amounts.", figure: "1", label: "wallet approval per step" },
    { number: "04", title: "Rell reads it back", line: "Hedera's record decides whether it worked.", ...last },
  ];
}

export function HowItRuns({ audit }: { audit: AuditSummary }): ReactNode {
  const steps = stepsFor(audit);
  const [active, setActive] = useState(0);
  const current = steps[active] ?? steps[0];

  return (
    <section id="how" className={styles.section} aria-labelledby="how-title">
      <div className={styles.sectionHead}>
        <div className={styles.sectionHeadMain}>
          <Pill>How it runs</Pill>
          <h2 id="how-title" className={styles.h2}>
            Find it. Judge it. Sign it.
          </h2>
        </div>
        <p className={styles.sideLine}>A list of tokens helps nobody. A decision with a price, a fee and a reason does.</p>
      </div>
      <div className={styles.howPanel}>
        <ol className={styles.howSteps}>
          {steps.map((step, index) => (
            <li key={step.number}>
              <button
                type="button"
                className={styles.howStep}
                data-active={index === active}
                aria-pressed={index === active}
                onClick={() => setActive(index)}
              >
                <span className={`${styles.howNumber} tabular`}>{step.number}</span>
                <span className={styles.howText}>
                  <span className={styles.howTitle}>{step.title}</span>
                  <span className={styles.howLine}>{step.line}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className={styles.howArt} aria-live="polite">
          {current ? (
            <div className={styles.frosted}>
              {current.figure !== null ? <span className={`${styles.bigFigure} tabular`}>{current.figure}</span> : null}
              <span className={styles.bigLabel}>{current.label}</span>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
