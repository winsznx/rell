import type { Network } from "@rell/core";
import type { ReactNode } from "react";
import { NetworkBadge } from "../network-badge/network-badge";
import styles from "./sheet-screen.module.css";

export function SheetScreen({ children }: { children: ReactNode }): ReactNode {
  return <main className={styles.screen}>{children}</main>;
}

interface SheetPlaceholderProps {
  network: Network;
  label: string;
  children: ReactNode;
}

export function SheetPlaceholder({ network, label, children }: SheetPlaceholderProps): ReactNode {
  return (
    <section className={styles.placeholder} aria-label={label}>
      <NetworkBadge network={network} readOnly={network === "mainnet"} />
      {children}
    </section>
  );
}
