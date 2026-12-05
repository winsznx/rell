"use client";

import type { AuthSession, TelegramLink } from "@rell/core";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button/button";
import { MeFrame } from "@/components/me-frame/me-frame";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { ApiError, createTelegramLink, deleteTelegramLink, getTelegramStatus } from "@/lib/api";
import type { TelegramStatus } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { formatTimeUtc } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

type Phase = { kind: "status" } | { kind: "link"; link: TelegramLink } | { kind: "unlinked" } | { kind: "failed"; message: string };

function TelegramPanel({ status, onChanged }: { status: TelegramStatus; onChanged: () => void }): ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: "status" });
  const [busy, setBusy] = useState(false);

  async function act(request: () => Promise<Phase>): Promise<void> {
    setBusy(true);
    try {
      setPhase(await request());
    } catch (cause) {
      setPhase({ kind: "failed", message: cause instanceof ApiError ? cause.message : COPY.sourceDown });
    } finally {
      setBusy(false);
    }
  }

  if (!status.enabled) return <StateMessage text="Telegram notices aren't set up on this server. Browser notices only." />;
  if (phase.kind === "unlinked") return <StateMessage text="Unlinked. Rell won't message you." />;
  if (phase.kind === "link") {
    return (
      <StateMessage text={`Open this link in Telegram before ${formatTimeUtc(phase.link.expiresAt)}.`}>
        <div>
          <ButtonLink href={phase.link.url} external>
            Open Telegram
          </ButtonLink>
        </div>
        <div>
          <Button variant="secondary" onClick={onChanged}>
            {COPY.checkAgain}
          </Button>
        </div>
      </StateMessage>
    );
  }
  if (status.linked) {
    return (
      <StateMessage text="We'll message you when something needs a signature.">
        <div>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await deleteTelegramLink();
                return { kind: "unlinked" };
              })
            }
          >
            Unlink
          </Button>
        </div>
      </StateMessage>
    );
  }
  return (
    <StateMessage text="Get a Telegram message when something needs a signature.">
      {phase.kind === "failed" ? <p role="alert">{phase.message}</p> : null}
      <div>
        <Button disabled={busy} onClick={() => void act(async () => ({ kind: "link", link: await createTelegramLink() }))}>
          Link Telegram
        </Button>
      </div>
    </StateMessage>
  );
}

function Notify({ session }: { session: AuthSession }): ReactNode {
  const { resource, reload } = useResource(getTelegramStatus);
  return (
    <Screen title="Telegram notices" network={session.network} lead="Notices only. Telegram can never approve anything.">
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
      {resource.status === "ready" ? <TelegramPanel key={String(resource.data.linked)} status={resource.data} onChanged={reload} /> : null}
    </Screen>
  );
}

export function NotifyScreen(): ReactNode {
  return <MeFrame active="limits">{(session) => <Notify session={session} />}</MeFrame>;
}
