import { defang } from "@rell/core";
import type { Network } from "@rell/core";
import type { ReactNode } from "react";
import { CheckForm } from "@/components/check-form/check-form";
import { NetworkBadge } from "@/components/network-badge/network-badge";
import { StateMessage } from "@/components/state-message/state-message";
import { COPY } from "@/lib/copy";
import boardStyles from "@/components/findings-board/findings-board.module.css";
import styles from "./check-view.module.css";

export function InvalidAccount({ input, network }: { input: string; network: Network }): ReactNode {
  return (
    <div className={boardStyles.page}>
      <div className={styles.meta}>
        <NetworkBadge network={network} readOnly={network === "mainnet"} />
      </div>
      <StateMessage text={COPY.invalidAccount} tone="problem" asHeading>
        <CheckForm network={network} defaultValue={defang(input).slice(0, 64)} />
      </StateMessage>
    </div>
  );
}
