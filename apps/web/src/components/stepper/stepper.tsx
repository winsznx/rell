import type { ReactNode } from "react";
import { Tag } from "../tag/tag";
import styles from "./stepper.module.css";

export interface StepperItem {
  id: string;
  name: string;
  done: boolean;
}

interface StepperProps {
  steps: StepperItem[];
  currentIndex: number;
}

export function Stepper({ steps, currentIndex }: StepperProps): ReactNode {
  const total = steps.length;
  return (
    <ol className={styles.stepper}>
      {steps.map((step, index) => {
        const current = index === currentIndex;
        return (
          <li key={step.id} className={styles.step} data-current={current} aria-current={current ? "step" : undefined}>
            <span className={`${styles.ordinal} tabular`} aria-hidden="true">
              {index + 1}
            </span>
            <span className={styles.name}>
              Step {index + 1} of {total}: {step.name}
            </span>
            {step.done ? <Tag kind="done" /> : null}
          </li>
        );
      })}
    </ol>
  );
}
