"use client";

import type { Candidate, Finding, Network } from "@rell/core";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { ApproveSheet } from "@/components/approve-sheet/approve-sheet";
import { Button, ButtonLink } from "@/components/button/button";
import { RefusalCard } from "@/components/refusal-card/refusal-card";
import { SheetPlaceholder, SheetScreen } from "@/components/sheet-screen/sheet-screen";
import { StateMessage } from "@/components/state-message/state-message";
import { Tag } from "@/components/tag/tag";
import { checkHref } from "@/lib/account-id";
import { planOf, toApprovePreview } from "@/lib/approve-view";
import { accountNotFound, COPY } from "@/lib/copy";
import { isActionableKind, toFindingView } from "@/lib/finding-view";
import { useCheck } from "@/lib/use-check";
import styles from "./review-screen.module.css";

interface ReviewScreenProps {
  accountId: string;
  network: Network;
  findingId: string;
  candidateId: string | null;
}

function signableCandidate(finding: Finding, candidateId: string | null): Candidate | undefined {
  if (!isActionableKind(finding.kind)) return undefined;
  const signable = finding.candidates.filter((candidate) => planOf(finding, candidate).length > 0);
  if (candidateId !== null) return signable.find((candidate) => candidate.id === candidateId);
  return signable.toSorted((a, b) => a.safetyRank - b.safetyRank)[0];
}

function NoPlan({ finding, backHref }: { finding: Finding; backHref: string }): ReactNode {
  const view = toFindingView(finding);
  return (
    <SheetPlaceholder network={finding.network} label="Preview">
      <div className={styles.finding}>
        <Tag kind={view.verdict} />
        <h1 className={styles.title}>{view.title}</h1>
        {view.refusalText === null ? <p className={styles.line}>{view.line}</p> : <RefusalCard text={view.refusalText} />}
      </div>
      <div className={styles.actions}>
        {view.verdict === "do" && finding.network === "testnet" && isActionableKind(finding.kind) ? (
          <ButtonLink href={`/connect?account=${encodeURIComponent(finding.accountId)}`}>{COPY.connectToAct}</ButtonLink>
        ) : null}
        <ButtonLink href={backHref} variant="secondary">
          Cancel
        </ButtonLink>
      </div>
    </SheetPlaceholder>
  );
}

function Preview({ finding, candidate, backHref }: { finding: Finding; candidate: Candidate; backHref: string }): ReactNode {
  const view = useMemo(() => toApprovePreview(finding, candidate), [finding, candidate]);
  return <ApproveSheet view={view} cancelHref={backHref} />;
}

export function ReviewScreen({ accountId, network, findingId, candidateId }: ReviewScreenProps): ReactNode {
  const { state, retry } = useCheck(accountId, network);
  const backHref = checkHref(accountId, network);

  if (state.status === "ready") {
    const finding = state.result.findings.find((entry) => entry.id === findingId);
    if (finding === undefined) {
      return (
        <SheetScreen>
          <SheetPlaceholder network={network} label="Preview">
            <StateMessage text={`No finding ${findingId} in this check.`} asHeading />
          </SheetPlaceholder>
        </SheetScreen>
      );
    }
    const candidate = signableCandidate(finding, candidateId);
    return (
      <SheetScreen>
        {candidate === undefined ? <NoPlan finding={finding} backHref={backHref} /> : <Preview finding={finding} candidate={candidate} backHref={backHref} />}
      </SheetScreen>
    );
  }

  return (
    <SheetScreen>
      <SheetPlaceholder network={network} label="Preview">
        {state.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" asHeading /> : null}
        {state.status === "not_found" ? <StateMessage text={accountNotFound(accountId, network)} asHeading /> : null}
        {state.status === "invalid" ? <StateMessage text={COPY.invalidAccount} tone="problem" asHeading /> : null}
        {state.status === "down" ? (
          <StateMessage text={COPY.sourceDown} tone="problem" asHeading>
            <div>
              <Button variant="secondary" onClick={retry}>
                {COPY.checkAgain}
              </Button>
            </div>
          </StateMessage>
        ) : null}
      </SheetPlaceholder>
    </SheetScreen>
  );
}
