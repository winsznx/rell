import type { AgentsResponse } from "@rell/core";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { RecordList } from "@/components/record-list/record-list";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { StatusWord } from "@/components/status-word/status-word";
import { COPY } from "@/lib/copy";
import { hashscanAccountUrl, hashscanTopicUrl } from "@/lib/hashscan";
import { fetchPublic } from "@/lib/public-api";

export const metadata: Metadata = { title: "Agents · Rell" };

const ROLE = {
  "rell-scout": { name: "Scout", line: "Proposes one option for each finding from the options code allows." },
  "rell-checker": { name: "Checker", line: "Forms its own view without Scout's reason and can veto." },
} as const;

export default async function AgentsPage(): Promise<ReactNode> {
  const data = await fetchPublic<AgentsResponse>("/api/agents");

  return (
    <PublicFrame>
      <Screen title="Agents" network="testnet" readOnly={false} lead="Two agents decide. One proposes. A second can veto.">
        {data === null ? <StateMessage text={COPY.sourceDown} tone="problem" /> : null}
        {data !== null ? (
          <RecordList
            label="Agents"
            rows={data.agents.map((agent) => ({
              id: agent.name,
              title: ROLE[agent.name].name,
              status: <StatusWord tone={agent.identitySequence === null ? "quiet" : "good"}>{agent.identitySequence === null ? "No identity record" : "Identity recorded"}</StatusWord>,
              meta: (
                <>
                  <span>{ROLE[agent.name].line}</span>
                  <span className="mono">{agent.uaid}</span>
                </>
              ),
              links: (
                <>
                  <a href={hashscanAccountUrl(agent.network, agent.accountId)} target="_blank" rel="noopener noreferrer">
                    Account <span className="mono">{agent.accountId}</span>
                  </a>
                  {agent.identitySequence !== null ? (
                    <Link href={`/audit#seq-${agent.identitySequence}`} prefetch={false}>
                      Identity record #{agent.identitySequence}
                    </Link>
                  ) : null}
                  {data.topicId !== null ? (
                    <a href={hashscanTopicUrl(agent.network, data.topicId)} target="_blank" rel="noopener noreferrer">
                      Topic <span className="mono">{data.topicId}</span>
                    </a>
                  ) : null}
                </>
              ),
            }))}
          />
        ) : null}
      </Screen>
    </PublicFrame>
  );
}
