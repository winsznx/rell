import type { ReactNode } from "react";
import { LandingFooter } from "../landing/landing-footer";
import { LandingHeader } from "../landing/landing-header";
import styles from "./public-frame.module.css";

export function PublicFrame({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className={styles.frame}>
      <LandingHeader appHref="/me" />
      <main className={styles.main}>{children}</main>
      <LandingFooter />
    </div>
  );
}
