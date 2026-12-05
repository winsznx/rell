import type { DependencyStatus, StatusResponse } from "@rell/core";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { RecordList } from "@/components/record-list/record-list";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { StatusWord } from "@/components/status-word/status-word";
import type { StatusTone } from "@/components/status-word/status-word";
import { COPY } from "@/lib/copy";
import { formatTimeUtc } from "@/lib/format";
import { fetchPublic } from "@/lib/public-api";

export const metadata: Metadata = { title: "Status · Rell" };

const STATUS: Record<DependencyStatus["status"], { tone: StatusTone; word: string }> = {
  up: { tone: "good", word: "Up" },
  degraded: { tone: "warn", word: "Degraded" },
  down: { tone: "bad", word: "Down" },
};

export default async function StatusPage(): Promise<ReactNode> {
  const data = await fetchPublic<StatusResponse>("/api/status");

  return (
    <PublicFrame>
      <Screen title="Status" network="testnet" readOnly={false}>
        {data === null ? <StateMessage text={COPY.sourceDown} tone="problem" /> : null}
        {data !== null ? (
          <RecordList
            label="Dependencies"
            rows={data.dependencies.map((dependency) => ({
              id: dependency.dependency,
              title: dependency.dependency,
              status: <StatusWord tone={STATUS[dependency.status].tone}>{STATUS[dependency.status].word}</StatusWord>,
              meta: (
                <>
                  <span>Checked {formatTimeUtc(dependency.checkedAt)}</span>
                  {dependency.latencyMs !== null ? <span className="tabular">{dependency.latencyMs} ms</span> : null}
                  {dependency.detail !== null ? <span>{dependency.detail}</span> : null}
                </>
              ),
            }))}
          />
        ) : null}
      </Screen>
    </PublicFrame>
  );
}
