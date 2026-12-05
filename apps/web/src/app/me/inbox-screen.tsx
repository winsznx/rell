"use client";

import type { AuthSession, DecisionsResponse } from "@rell/core";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button/button";
import { FindingsBoard } from "@/components/findings-board/findings-board";
import type { BoardItem } from "@/components/findings-board/findings-board";
import { MeFrame } from "@/components/me-frame/me-frame";
import { NetworkBadge } from "@/components/network-badge/network-badge";
import { StateMessage } from "@/components/state-message/state-message";
import { ApiError, chooseCandidate, declineDecision, listDecisions, startScan } from "@/lib/api";
import { COPY, weighing } from "@/lib/copy";
import { inboxItems, inboxSummary, isModelDown } from "@/lib/inbox-view";
import type { InboxAction, InboxItem } from "@/lib/inbox-view";
import { useResource } from "@/lib/use-resource";
import styles from "./inbox-screen.module.css";

type Pending = { kind: "scan" } | { kind: "action"; decisionId: string } | null;

function ActionButtons({ item, pending, onAction }: { item: InboxItem; pending: Pending; onAction: (item: InboxItem, action: InboxAction) => void }): ReactNode {
  const busy = pending !== null;
  return (
    <>
      {item.actions.map((action, index) =>
        action.type === "open" ? (
          <ButtonLink key={action.label} href={action.href} size="compact" variant={index === 0 ? "primary" : "secondary"}>
            {action.label}
          </ButtonLink>
        ) : (
          <Button
            key={action.label}
            size="compact"
            variant={action.type === "choose" && index === 0 ? "primary" : "secondary"}
            disabled={busy}
            onClick={() => onAction(item, action)}
          >
            {action.label}
          </Button>
        ),
      )}
    </>
  );
}

function Inbox({ session }: { session: AuthSession }): ReactNode {
  const { resource, reload, replace } = useResource(listDecisions);
  const [pending, setPending] = useState<Pending>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const autoScanned = useRef(false);

  const data = resource.status === "ready" ? resource.data : null;
  const items = useMemo(() => (data === null ? [] : inboxItems(data)), [data]);

  async function run(next: Pending, request: () => Promise<DecisionsResponse>): Promise<void> {
    setPending(next);
    setProblem(null);
    try {
      replace(await request());
    } catch (cause) {
      setProblem(cause instanceof ApiError ? cause.message : COPY.sourceDown);
    } finally {
      setPending(null);
    }
  }

  const firstVisit = data !== null && data.decisions.length === 0;
  useEffect(() => {
    // A first visit with no decisions at all starts one scan; later scans are the owner's call.
    if (!firstVisit || autoScanned.current) return;
    autoScanned.current = true;
    void run({ kind: "scan" }, startScan);
  }, [firstVisit]);

  function handleAction(item: InboxItem, action: InboxAction): void {
    if (action.type === "choose") void run({ kind: "action", decisionId: item.id }, () => chooseCandidate(item.id, { candidateId: action.candidateId }));
    if (action.type === "decline") void run({ kind: "action", decisionId: item.id }, () => declineDecision(item.id));
    if (action.type === "rescan") void run({ kind: "scan" }, startScan);
  }

  const boardItems: BoardItem[] = items.map((item) => ({
    id: item.id,
    view: item.view,
    group: item.group,
    actions: <ActionButtons item={item} pending={pending} onAction={handleAction} />,
  }));

  const scanning = pending?.kind === "scan";

  return (
    <FindingsBoard
      items={scanning ? [] : boardItems}
      header={
        <>
          <header className={styles.header}>
            <NetworkBadge network={session.network} readOnly={session.network === "mainnet"} />
            <h1 className={`${styles.heading} mono`}>{session.accountId}</h1>
          </header>
          {resource.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" /> : null}
          {resource.status === "down" ? (
            <StateMessage text={COPY.sourceDown} tone="problem">
              <div>
                <Button variant="secondary" onClick={reload}>
                  {COPY.checkAgain}
                </Button>
              </div>
            </StateMessage>
          ) : null}
          {scanning ? <StateMessage text={weighing(data?.findings.length ?? 0)} tone="loading" /> : null}
          {data !== null && !scanning ? (
            <>
              {items.length > 0 ? (
                <div className={styles.summaryRow}>
                  <p className={styles.summary}>{inboxSummary(items)}</p>
                  <Button variant="secondary" onClick={() => void run({ kind: "scan" }, startScan)} disabled={pending !== null}>
                    {COPY.checkAgain}
                  </Button>
                </div>
              ) : null}
              {isModelDown(data) ? (
                <p className={styles.notice} role="status">
                  <span className={styles.noticeMark} aria-hidden="true" />
                  {COPY.modelDown}
                </p>
              ) : null}
              {problem !== null ? (
                <p className={styles.notice} role="alert">
                  <span className={styles.problemMark} aria-hidden="true" />
                  {problem}
                </p>
              ) : null}
              {items.length === 0 ? (
                <StateMessage text={COPY.nothingFound}>
                  <div>
                    <Button variant="secondary" onClick={() => void run({ kind: "scan" }, startScan)} disabled={pending !== null}>
                      {COPY.checkAgain}
                    </Button>
                  </div>
                </StateMessage>
              ) : null}
            </>
          ) : null}
        </>
      }
    />
  );
}

export function InboxScreen(): ReactNode {
  return <MeFrame active="findings">{(session) => <Inbox session={session} />}</MeFrame>;
}
