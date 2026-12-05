"use client";

import { useMemo } from "react";
import type { ReactNode } from "react";
import { ApproveSheet } from "@/components/approve-sheet/approve-sheet";
import { Button, ButtonLink } from "@/components/button/button";
import { Receipt } from "@/components/receipt/receipt";
import { SheetPlaceholder, SheetScreen } from "@/components/sheet-screen/sheet-screen";
import { StateMessage } from "@/components/state-message/state-message";
import { toApproveView } from "@/lib/approve-view";
import { COPY } from "@/lib/copy";
import { isReceiptState, toReceiptView } from "@/lib/receipt-view";
import { useDecision } from "@/lib/use-decision";
import type { DecisionLoad } from "@/lib/use-decision";

const INBOX_HREF = "/me";

function DecisionSheet({ load }: { load: Extract<DecisionLoad, { status: "ready" }> }): ReactNode {
  const { decision, finding } = load;
  const receipt = useMemo(() => (isReceiptState(decision.state) ? toReceiptView(decision, finding) : null), [decision, finding]);
  const view = useMemo(() => toApproveView(decision, finding), [decision, finding]);
  if (receipt !== null) return <Receipt view={receipt} backHref={INBOX_HREF} />;
  return <ApproveSheet view={view} cancelHref={INBOX_HREF} />;
}

export function ApproveScreen({ decisionId }: { decisionId: string }): ReactNode {
  const { load, retry } = useDecision(decisionId);

  return (
    <SheetScreen>
      {load.status === "ready" ? (
        <DecisionSheet load={load} />
      ) : (
        <SheetPlaceholder network="testnet" label="Approve">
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
        </SheetPlaceholder>
      )}
    </SheetScreen>
  );
}
