import type { Network } from "@rell/core";
import type { ReactNode } from "react";
import { NetworkBadge } from "../network-badge/network-badge";
import styles from "./screen.module.css";

interface ScreenProps {
  title: string;
  network: Network;
  readOnly?: boolean;
  lead?: string;
  meta?: ReactNode;
  monoTitle?: boolean;
  children?: ReactNode;
}

/** Page frame for every app screen: network first, then the heading, then the content. */
export function Screen({ title, network, readOnly = network === "mainnet", lead, meta, monoTitle = false, children }: ScreenProps): ReactNode {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.meta}>
          <NetworkBadge network={network} readOnly={readOnly} />
          {meta}
        </div>
        <h1 className={`${styles.title} ${monoTitle ? "mono" : ""}`}>{title}</h1>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
      </header>
      {children}
    </div>
  );
}
