"use client";

import type { AuthSession } from "@rell/core";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button/button";
import { SheetPlaceholder, SheetScreen } from "@/components/sheet-screen/sheet-screen";
import { StateMessage } from "@/components/state-message/state-message";
import { ApiError, createAuthChallenge, getSession, logout, verifyAuth } from "@/lib/api";
import { COPY } from "@/lib/copy";
import {
  canSignMessages,
  connectWallet,
  getConnector,
  isWalletRejection,
  onRequiredNetwork,
  sessionOf,
  signingPathOf,
  signMessage,
  walletConfigured, WalletError } from "@/lib/wallet";
import type { WalletSession } from "@/lib/wallet";
import styles from "./connect-screen.module.css";

type Phase =
  | { kind: "loading" }
  | { kind: "unconfigured" }
  | { kind: "idle" }
  | { kind: "connecting" }
  | { kind: "wrong_network"; wallet: WalletSession }
  | { kind: "unsupported"; wallet: WalletSession }
  | { kind: "ready"; wallet: WalletSession }
  | { kind: "signing"; wallet: WalletSession }
  | { kind: "declined"; wallet: WalletSession }
  | { kind: "failed"; wallet: WalletSession; message: string }
  | { kind: "verified"; session: AuthSession };

function phaseForWallet(wallet: WalletSession): Phase {
  if (!onRequiredNetwork(wallet)) return { kind: "wrong_network", wallet };
  if (!canSignMessages(wallet) || signingPathOf(wallet) === null) return { kind: "unsupported", wallet };
  return { kind: "ready", wallet };
}

async function initialPhase(signal: AbortSignal): Promise<Phase> {
  try {
    return { kind: "verified", session: await getSession(signal) };
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    if (!(cause instanceof ApiError) || cause.status !== 401) console.warn("Session check failed", cause);
  }
  if (!walletConfigured()) return { kind: "unconfigured" };
  const restored = sessionOf(await getConnector());
  return restored === null ? { kind: "idle" } : phaseForWallet(restored);
}

export function ConnectScreen({ checkedAccount }: { checkedAccount: string | null }): ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    initialPhase(controller.signal).then(setPhase, (cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      console.error("Wallet setup failed", cause);
      setPhase({ kind: "idle" });
    });
    return () => controller.abort();
  }, []);

  async function handleConnect(): Promise<void> {
    setPhase({ kind: "connecting" });
    try {
      setPhase(phaseForWallet(await connectWallet()));
    } catch (cause) {
      if (!isWalletRejection(cause)) console.error("Wallet connection failed", cause);
      setPhase({ kind: "idle" });
    }
  }

  async function handleSign(wallet: WalletSession): Promise<void> {
    setPhase({ kind: "signing", wallet });
    try {
      const challenge = await createAuthChallenge({ accountId: wallet.accountId, network: "testnet" });
      const signatureMap = await signMessage(wallet.accountId, challenge.message);
      const session = await verifyAuth({ challengeId: challenge.challengeId, accountId: wallet.accountId, signatureMap, acceptedPublicTrail: true });
      setPhase({ kind: "verified", session });
    } catch (cause) {
      if (isWalletRejection(cause)) return setPhase({ kind: "declined", wallet });
      setPhase({ kind: "failed", wallet, message: cause instanceof ApiError || cause instanceof WalletError ? cause.message : COPY.sourceDown });
    }
  }

  async function handleSignOut(): Promise<void> {
    try {
      await logout();
    } catch (cause) {
      console.error("Sign out failed", cause);
    }
    setPhase(walletConfigured() ? { kind: "idle" } : { kind: "unconfigured" });
  }

  const wallet = "wallet" in phase ? phase.wallet : null;
  const differs = wallet !== null && checkedAccount !== null && wallet.accountId !== checkedAccount;

  return (
    <SheetScreen>
      <SheetPlaceholder network="testnet" label="Connect">
        {phase.kind === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" asHeading /> : null}

        {phase.kind === "unconfigured" || phase.kind === "idle" || phase.kind === "connecting" ? (
          <StateMessage text={COPY.connectWallet} asHeading tone={phase.kind === "connecting" ? "loading" : "neutral"}>
            {phase.kind === "unconfigured" ? <p className={styles.note}>{COPY.walletUnconfigured}</p> : null}
            {phase.kind === "connecting" ? <p className={styles.note}>{COPY.waitingForWallet}</p> : null}
            <div className={styles.actions}>
              <Button onClick={() => void handleConnect()} disabled={phase.kind !== "idle"}>
                {COPY.connect}
              </Button>
              {phase.kind === "unconfigured" ? (
                <ButtonLink href={checkedAccount === null ? "/#check" : `/a/${checkedAccount}`} variant="secondary">
                  Check my account
                </ButtonLink>
              ) : null}
            </div>
          </StateMessage>
        ) : null}

        {phase.kind === "wrong_network" ? <StateMessage text="Switch your wallet to Hedera testnet." tone="problem" asHeading /> : null}
        {phase.kind === "unsupported" ? <StateMessage text="This wallet can't sign what Rell needs. Use HashPack." tone="problem" asHeading /> : null}

        {phase.kind === "ready" || phase.kind === "signing" || phase.kind === "declined" || phase.kind === "failed" ? (
          <div className={styles.sign}>
            <h1 className={styles.heading}>Sign a free message to show this account is yours. It moves nothing.</h1>
            <p className={`${styles.account} mono`}>{phase.wallet.accountId}</p>
            {differs ? (
              <p className={styles.warning} role="status">
                <span className={styles.warningMark} aria-hidden="true" />
                This wallet holds {phase.wallet.accountId}, not {checkedAccount}.
              </p>
            ) : null}
            <label className={styles.trail}>
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.currentTarget.checked)} className={styles.checkbox} />
              <span>{COPY.publicTrail}</span>
            </label>
            {phase.kind === "signing" ? <p className={styles.note} role="status">{COPY.waitingForWallet}</p> : null}
            {phase.kind === "declined" ? <p className={styles.note} role="status">Declined. Nothing changed.</p> : null}
            {phase.kind === "failed" ? (
              <p className={styles.warning} role="alert">
                <span className={styles.problemMark} aria-hidden="true" />
                {phase.message}
              </p>
            ) : null}
            <Button onClick={() => void handleSign(phase.wallet)} disabled={!accepted || phase.kind === "signing"}>
              Sign message
            </Button>
          </div>
        ) : null}

        {phase.kind === "verified" ? (
          <StateMessage text={`Signed in as ${phase.session.accountId}.`} asHeading>
            <div className={styles.actions}>
              <ButtonLink href="/me">Open app</ButtonLink>
              <Button variant="secondary" onClick={() => void handleSignOut()}>
                Sign out
              </Button>
            </div>
          </StateMessage>
        ) : null}
      </SheetPlaceholder>
    </SheetScreen>
  );
}
