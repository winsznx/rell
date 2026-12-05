"use client";

import type { AuthSession } from "@rell/core";
import type { ReactNode } from "react";
import { Button } from "@/components/button/button";
import { MeFrame } from "@/components/me-frame/me-frame";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { getHoldings } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { useResource } from "@/lib/use-resource";

function Holdings({ session }: { session: AuthSession }): ReactNode {
  const { resource, reload } = useResource(getHoldings);
  return (
    <Screen title="Holdings" network={session.network}>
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
      {resource.status === "ready" ? <StateMessage text={resource.data.note} /> : null}
    </Screen>
  );
}

export function HoldingsScreen(): ReactNode {
  return <MeFrame active="holdings">{(session) => <Holdings session={session} />}</MeFrame>;
}
