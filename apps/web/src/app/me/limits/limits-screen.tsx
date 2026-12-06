"use client";

import type { AuthSession, LimitsResponse } from "@rell/core";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button/button";
import { Field } from "@/components/field/field";
import { MeFrame } from "@/components/me-frame/me-frame";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";
import { ApiError, createLimitsChallenge, deleteMyData, getLimits, putLimits } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { formatDateTimeUtc } from "@/lib/format";
import { draftOf, LIMIT_FIELDS, validateDraft } from "@/lib/limits-form";
import type { LimitsDraft, LimitsField } from "@/lib/limits-form";
import { useResource } from "@/lib/use-resource";
import { isWalletRejection, signMessage, walletConfigured, WalletError } from "@/lib/wallet";
import styles from "./limits-screen.module.css";

type Phase = { kind: "view" } | { kind: "editing" } | { kind: "invalid"; field: LimitsField; message: string } | { kind: "signing" } | { kind: "saved" } | { kind: "failed"; message: string };

function LimitsForm({ session, initial, onSaved }: { session: AuthSession; initial: LimitsResponse; onSaved: (next: LimitsResponse) => void }): ReactNode {
  const [draft, setDraft] = useState<LimitsDraft>(() => draftOf(initial.limits));
  const [phase, setPhase] = useState<Phase>({ kind: "view" });
  const configured = walletConfigured();

  function update(key: LimitsField, value: string): void {
    setDraft((current) => ({ ...current, [key]: value }));
    setPhase({ kind: "editing" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const checked = validateDraft(draft);
    if ("field" in checked) return setPhase({ kind: "invalid", field: checked.field, message: checked.message });
    setPhase({ kind: "signing" });
    try {
      const challenge = await createLimitsChallenge(checked.limits);
      const signatureMap = await signMessage(session.accountId, challenge.message);
      onSaved(await putLimits({ challengeId: challenge.challengeId, limits: checked.limits, signatureMap }));
      setPhase({ kind: "saved" });
    } catch (cause) {
      if (isWalletRejection(cause)) return setPhase({ kind: "failed", message: "Declined. Nothing changed." });
      setPhase({ kind: "failed", message: cause instanceof ApiError || cause instanceof WalletError ? cause.message : COPY.sourceDown });
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
      <div className={styles.fields}>
        {LIMIT_FIELDS.map((field) => (
          <Field
            key={field.key}
            label={field.label}
            name={field.key}
            value={draft[field.key]}
            onChange={(event) => update(field.key, event.currentTarget.value)}
            inputMode="decimal"
            autoComplete="off"
            error={phase.kind === "invalid" && phase.field === field.key ? phase.message : null}
            {...(field.key === "slippage" ? { hint: "Range 0.3 to 3.0" } : {})}
            trailing={<span className={styles.unit}>{field.unit}</span>}
          />
        ))}
      </div>
      {phase.kind === "signing" ? <p className={styles.status} role="status">{COPY.waitingForWallet}</p> : null}
      {phase.kind === "saved" ? (
        <p className={styles.status} role="status">
          <span className={styles.savedMark} aria-hidden="true" />
          Saved. Rell checks these from now on.
        </p>
      ) : null}
      {phase.kind === "failed" ? (
        <p className={styles.status} role="alert">
          <span className={styles.problemMark} aria-hidden="true" />
          {phase.message}
        </p>
      ) : null}
      {!configured ? <p className={styles.note}>{COPY.walletUnconfigured}</p> : null}
      <div className={styles.actions}>
        <Button type="submit" disabled={!configured || phase.kind === "view" || phase.kind === "signing" || phase.kind === "saved"}>
          Sign and save
        </Button>
      </div>
      <p className={styles.note}>Hedera doesn&apos;t enforce these. Your wallet prompt is the final check.</p>
    </form>
  );
}

function YourData(): ReactNode {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function handleDelete(): Promise<void> {
    try {
      await deleteMyData();
      router.push("/connect");
    } catch (cause) {
      setFailure(cause instanceof ApiError || cause instanceof WalletError ? cause.message : COPY.sourceDown);
    }
  }

  return (
    <section className={styles.data} aria-labelledby="data-title">
      <h2 id="data-title" className={styles.dataTitle}>
        Your data
      </h2>
      <p className={styles.note}>Rell keeps your account ID, findings and decisions. Records on the Hedera topic can&apos;t be deleted.</p>
      <p className={styles.note}>
        <Link href="/me/notify" className={styles.link}>
          Telegram notices
        </Link>
      </p>
      {failure !== null ? <p role="alert">{failure}</p> : null}
      <div className={styles.actions}>
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => void handleDelete()}>
              Delete my data
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            Delete my data
          </Button>
        )}
      </div>
    </section>
  );
}

function Limits({ session }: { session: AuthSession }): ReactNode {
  const { resource, reload, replace } = useResource(getLimits);
  const updatedAt = resource.status === "ready" ? resource.data.updatedAt : null;
  return (
    <Screen
      title="Your limits"
      network={session.network}
      lead="Rell checks these before it asks and again before it sends."
      {...(updatedAt !== null ? { meta: <span>Signed {formatDateTimeUtc(updatedAt)}</span> } : {})}
    >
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
      {resource.status === "ready" ? <LimitsForm session={session} initial={resource.data} onSaved={replace} /> : null}
      <YourData />
    </Screen>
  );
}

export function LimitsScreen(): ReactNode {
  return <MeFrame active="limits">{(session) => <Limits session={session} />}</MeFrame>;
}
