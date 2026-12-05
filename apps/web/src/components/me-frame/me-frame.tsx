"use client";

import type { AuthSession } from "@rell/core";
import type { ReactNode } from "react";
import { getSession } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { useResource } from "@/lib/use-resource";
import { AppShell } from "../app-shell/app-shell";
import type { ShellSection } from "../app-shell/app-shell";
import { Button, ButtonLink } from "../button/button";
import { NetworkBadge } from "../network-badge/network-badge";
import { StateMessage } from "../state-message/state-message";
import styles from "./me-frame.module.css";

interface MeFrameProps {
  active: ShellSection;
  children: (session: AuthSession) => ReactNode;
}

/** The signed-in app frame. Every /me screen needs a verified session; without one it says how to get it. */
export function MeFrame({ active, children }: MeFrameProps): ReactNode {
  const { resource, reload } = useResource(getSession);
  const session = resource.status === "ready" ? resource.data : null;

  return (
    <AppShell accountId={session?.accountId ?? null} network={session?.network ?? "testnet"} active={active} findingsHref="/me">
      {session !== null ? (
        children(session)
      ) : (
        <div className={styles.page}>
          <NetworkBadge network="testnet" readOnly={false} />
          {resource.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" asHeading /> : null}
          {resource.status === "signed_out" ? (
            <StateMessage text={COPY.connectWallet} asHeading>
              <div>
                <ButtonLink href="/connect">{COPY.connect}</ButtonLink>
              </div>
            </StateMessage>
          ) : null}
          {resource.status === "down" ? (
            <StateMessage text={COPY.sourceDown} tone="problem" asHeading>
              <div>
                <Button variant="secondary" onClick={reload}>
                  {COPY.checkAgain}
                </Button>
              </div>
            </StateMessage>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
