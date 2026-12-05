"use client";

import { useMemo } from "react";
import type { ReactNode } from "react";
import { ApproveSheet } from "@/components/approve-sheet/approve-sheet";
import { Button, ButtonLink } from "@/components/button/button";
import { NetworkBadge } from "@/components/network-badge/network-badge";
import { StateMessage } from "@/components/state-message/state-message";
import { toApproveView } from "@/lib/approve-view";
import { COPY } from "@/lib/copy";
import { useDecision } from "@/lib/use-decision";
import type { DecisionLoad } from "@/lib/use-decision";
import styles from "./approve-screen.module.css";

const INBOX_HREF = "/me";

function ReadySheet({ load }: { load: Extract<DecisionLoad, { status: "ready" }> }): ReactNode {
  const view = useMemo(() => toApproveView(load.decision, load.finding), [load.decision, load.finding]);
  return <ApproveSheet view={view} cancelHref={INBOX_HREF} />;
}

export function ApproveScreen({ decisionId }: { decisionId: string }): ReactNode {
  const { load, retry } = useDecision(decisionId);

  return (
    <main className={styles.screen}>
      {load.status === "ready" ? (
        <ReadySheet load={load} />
      ) : (
        <section className={styles.placeholder} aria-label="Approve">
          <NetworkBadge network="testnet" readOnly={false} />
          {load.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" asHeading /> : null}
          {load.status === "signed_out" ? (
            <StateMessage text={COPY.connectWallet} asHeading>
              <div>
                <ButtonLink href="/connect">{COPY.connect}</ButtonLink>
              </div>
            </StateMessage>
          ) : null}
          {load.status === "missing" ? <StateMessage text={`No proposal ${decisionId}.`} asHeading /> : null}
          {load.status === "down" ? (
            <StateMessage text={COPY.sourceDown} tone="problem" asHeading>
              <div>
                <Button variant="secondary" onClick={retry}>
                  {COPY.checkAgain}
                </Button>
              </div>
            </StateMessage>
          ) : null}
        </section>
      )}
    </main>
  );
}
