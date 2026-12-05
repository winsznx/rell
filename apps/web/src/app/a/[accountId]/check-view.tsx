"use client";

import { renderRefusal } from "@rell/core";
import type { CheckResult, Network } from "@rell/core";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button/button";
import { CheckForm } from "@/components/check-form/check-form";
import { FindingsBoard } from "@/components/findings-board/findings-board";
import type { BoardItem } from "@/components/findings-board/findings-board";
import boardStyles from "@/components/findings-board/findings-board.module.css";
import { NetworkBadge } from "@/components/network-badge/network-badge";
import { RefusalCard } from "@/components/refusal-card/refusal-card";
import { StateMessage } from "@/components/state-message/state-message";
import { accountNotFound, COPY } from "@/lib/copy";
import { summaryLine, toFindingView } from "@/lib/finding-view";
import { formatDateTimeUtc } from "@/lib/format";
import { useCheck } from "@/lib/use-check";
import styles from "./check-view.module.css";

const SOURCE_NAME: Record<keyof CheckResult["sources"], string> = {
  account: "account",
  airdrops: "airdrops",
  allowances: "approvals",
  tokens: "token details",
  pools: "pools",
  quotes: "prices",
  staking: "staking",
};

const MULTI_SIGNATURE = new Set<CheckResult["keyType"]>(["KEY_LIST", "THRESHOLD"]);

interface CheckViewProps {
  accountId: string;
  network: Network;
}

function Header({ accountId, network, readOnly, checkedAt }: { accountId: string; network: Network; readOnly: boolean; checkedAt?: string }): ReactNode {
  return (
    <header className={styles.header}>
      <div className={styles.meta}>
        <NetworkBadge network={network} readOnly={readOnly} />
        {checkedAt ? <span className={styles.checkedAt}>Checked {formatDateTimeUtc(checkedAt)}</span> : null}
      </div>
      <h1 className={`${styles.heading} mono`}>{accountId}</h1>
    </header>
  );
}

function downSources(result: CheckResult): string[] {
  return (Object.keys(result.sources) as (keyof CheckResult["sources"])[])
    .filter((key) => result.sources[key] === "down")
    .map((key) => SOURCE_NAME[key]);
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function reviewHref(result: CheckResult, findingId: string): string {
  const base = `/a/${encodeURIComponent(result.accountId)}/review/${encodeURIComponent(findingId)}`;
  return result.network === "testnet" ? base : `${base}?network=${result.network}`;
}

function emptyKindLines(result: CheckResult): string[] {
  const kinds = new Set(result.findings.map((finding) => finding.kind));
  const lines: string[] = [];
  if (!kinds.has("airdrop") && result.sources.airdrops === "ok") lines.push(COPY.noAirdrops);
  if (!kinds.has("allowance") && result.sources.allowances === "ok") lines.push(COPY.noApprovals);
  return lines;
}

function Results({ result }: { result: CheckResult }): ReactNode {
  const items = useMemo<BoardItem[]>(() => {
    const multiSignature = MULTI_SIGNATURE.has(result.keyType);
    const canReview = !result.readOnly && !multiSignature;
    return result.findings.map((finding) => ({
      id: finding.id,
      view: toFindingView(finding),
      group: finding.verdict,
      actions:
        canReview && finding.verdict === "do" ? (
          <ButtonLink href={reviewHref(result, finding.id)} variant="secondary" size="compact">
            Review the plan
          </ButtonLink>
        ) : null,
    }));
  }, [result]);

  const multiSignature = MULTI_SIGNATURE.has(result.keyType);
  const canAct = !result.readOnly && !multiSignature && result.findings.some((finding) => finding.verdict === "do");
  const missing = downSources(result);
  const emptyLines = emptyKindLines(result);

  return (
    <FindingsBoard
      items={items}
      header={
        <>
          <Header accountId={result.accountId} network={result.network} readOnly={result.readOnly} checkedAt={result.checkedAt} />
          {result.findings.length > 0 ? (
            <div className={styles.summaryRow}>
              <p className={styles.summary}>{summaryLine(result.findings)}</p>
              {canAct ? (
                <ButtonLink href={`/connect?account=${encodeURIComponent(result.accountId)}`}>{COPY.connectToAct}</ButtonLink>
              ) : null}
            </div>
          ) : null}
          {multiSignature ? <RefusalCard text={renderRefusal({ code: "key_type", params: {} })} /> : null}
          {missing.length > 0 ? (
            <p className={styles.partial} role="status">
              <span className={styles.partialMark} aria-hidden="true" />
              Couldn&apos;t read {joinList(missing)}. Findings below still stand.
            </p>
          ) : null}
          {result.findings.length === 0 && missing.length === 0 ? <StateMessage text={COPY.nothingFound} /> : null}
        </>
      }
      footer={
        result.findings.length > 0 && emptyLines.length > 0 ? (
          <ul className={styles.emptyLines}>
            {emptyLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null
      }
    />
  );
}

export function CheckView({ accountId, network }: CheckViewProps): ReactNode {
  const { state, retry } = useCheck(accountId, network);
  const readOnly = network === "mainnet";

  if (state.status === "ready") return <Results result={state.result} />;

  return (
    <div className={boardStyles.page}>
      <Header accountId={accountId} network={network} readOnly={readOnly} />
      {state.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" /> : null}
      {state.status === "not_found" ? (
        <StateMessage text={accountNotFound(accountId, network)}>
          <CheckForm network={network} label="Check another account" />
        </StateMessage>
      ) : null}
      {state.status === "invalid" ? (
        <StateMessage text={COPY.invalidAccount} tone="problem">
          <CheckForm network={network} defaultValue={accountId} />
        </StateMessage>
      ) : null}
      {state.status === "down" ? (
        <StateMessage text={COPY.sourceDown} tone="problem">
          <div>
            <Button variant="secondary" onClick={retry}>
              {COPY.checkAgain}
            </Button>
          </div>
        </StateMessage>
      ) : null}
    </div>
  );
}
