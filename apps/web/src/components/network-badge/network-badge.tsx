import type { Network } from "@rell/core";
import type { ReactNode } from "react";
import { networkLabel } from "@/lib/account-id";
import styles from "./network-badge.module.css";

interface NetworkBadgeProps {
  network: Network;
  readOnly: boolean;
}

export function NetworkBadge({ network, readOnly }: NetworkBadgeProps): ReactNode {
  return (
    <span className={`${styles.badge} ${readOnly ? styles.readOnly : ""}`}>
      <span className={styles.dot} aria-hidden="true" />
      {networkLabel(network, readOnly)}
    </span>
  );
}
