"use client";

import { NETWORK_IDS, REFUSAL_TEXT } from "@rell/core";
import type { AuthSession, Decision, Finding, Step, StepResult } from "@rell/core";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ApproveSheet } from "@/components/approve-sheet/approve-sheet";
import { Button, ButtonLink } from "@/components/button/button";
import { Receipt } from "@/components/receipt/receipt";
import { SheetPlaceholder, SheetScreen } from "@/components/sheet-screen/sheet-screen";
import { StateMessage } from "@/components/state-message/state-message";
import { ApiError, buildNextStep, getSession, getStep, listDecisions, recordWalletSubmitted, submitSignature } from "@/lib/api";
import { planOf, toApproveView, withOverlay } from "@/lib/approve-view";
import type { Overlay } from "@/lib/approve-view";
import { COPY } from "@/lib/copy";
import { isReceiptState, toReceiptView } from "@/lib/receipt-view";
import { useResource } from "@/lib/use-resource";
import {
  base64ToBytes,
  getConnector,
  isWalletRejection,
  onRequiredNetwork,
  sessionOf,
  signAndExecuteBytes,
  signingPathOf,
  signTransactionBytes,
  walletConfigured, WalletError } from "@/lib/wallet";
import type { SigningPath, WalletSession } from "@/lib/wallet";
import styles from "./approve-screen.module.css";

const INBOX_HREF = "/me";
const POLL_MS = 3000;
const POLL_LIMIT = 20;
const SIGN_THEN_SUBMIT_NOTE = "Rell checks the signed transaction before it sends.";
const WALLET_EXECUTES_NOTE = "Your wallet sends it. Rell can't check it after you sign.";
const WALLET_SENT_NOTE = "Your wallet sent it. Rell could not re-check it after you signed.";

interface Loaded {
  session: AuthSession;
  decision: Decision;
  finding: Finding;
}

type WalletState = { kind: "loading" } | { kind: "unconfigured" } | { kind: "disconnected" } | { kind: "connected"; wallet: WalletSession };

class FlowStop extends Error {}

async function loadDecision(decisionId: string, signal: AbortSignal): Promise<Loaded | null> {
  const [session, { decisions, findings }] = await Promise.all([getSession(signal), listDecisions(signal)]);
  const decision = decisions.find((entry) => entry.id === decisionId);
  const finding = decision === undefined ? undefined : findings.find((entry) => entry.id === decision.findingId);
  return decision === undefined || finding === undefined ? null : { session, decision, finding };
}

async function walletState(): Promise<WalletState> {
  if (!walletConfigured()) return { kind: "unconfigured" };
  const wallet = sessionOf(await getConnector());
  return wallet === null ? { kind: "disconnected" } : { kind: "connected", wallet };
}

function mergeStep(decision: Decision, step: Step): Decision {
  return { ...decision, steps: [...decision.steps.filter((entry) => entry.id !== step.id), step] };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isStepResult(value: Awaited<ReturnType<typeof getStep>>): value is StepResult {
  return "decision" in value;
}

function DecisionFlow({ loaded }: { loaded: Loaded }): ReactNode {
  const { session, finding } = loaded;
  const [decision, setDecision] = useState(loaded.decision);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [wallet, setWallet] = useState<WalletState>({ kind: "loading" });
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    walletState().then(
      (state) => {
        if (active) setWallet(state);
      },
      (cause: unknown) => {
        console.error("Wallet setup failed", cause);
        if (active) setWallet({ kind: "disconnected" });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const candidate = finding.candidates.find((option) => option.id === decision.candidateId);
  const plan = useMemo(() => planOf(finding, candidate), [finding, candidate]);
  const path: SigningPath | null = wallet.kind === "connected" && onRequiredNetwork(wallet.wallet) ? signingPathOf(wallet.wallet) : null;
  const baseView = useMemo(() => toApproveView(decision, finding), [decision, finding]);
  const view = withOverlay(
    { ...baseView, signingNote: baseView.signingNote ?? (path === "wallet_executes" ? WALLET_EXECUTES_NOTE : path === "sign_then_submit" ? SIGN_THEN_SUBMIT_NOTE : null) },
    overlay,
  );

  async function refresh(): Promise<void> {
    const { decisions } = await listDecisions();
    const fresh = decisions.find((entry) => entry.id === decision.id);
    if (fresh !== undefined) setDecision(fresh);
  }

  async function settle(result: StepResult): Promise<StepResult> {
    let current = result;
    for (let attempt = 0; current.step.state === "unknown" && attempt < POLL_LIMIT; attempt += 1) {
      setDecision(current.decision);
      setOverlay({ state: "unknown" });
      await sleep(POLL_MS);
      const polled = await getStep(current.step.id);
      if (isStepResult(polled)) current = polled;
      else {
        const fresh = polled.decisions.decisions.find((entry) => entry.id === decision.id);
        if (fresh !== undefined) current = { decision: fresh, step: polled.step, next: null };
      }
    }
    return current;
  }

  async function signOneStep(accountId: string, signingPath: SigningPath): Promise<StepResult> {
    setOverlay({ state: "building" });
    const built = await buildNextStep(decision.id);
    setDecision((current) => mergeStep(current, built.step));

    const bytes = base64ToBytes(built.transactionBytes);
    const expectation = plan[built.step.ordinal];
    // The verifier carries the Hedera SDK; it loads only when there are bytes to check.
    const { verifyTransactionBytes } = await import("@rell/verify");
    const routerV1 = NETWORK_IDS[finding.network].routerV1;
    const verdict =
      expectation === undefined
        ? { ok: false as const, problems: ["no planned step for this ordinal"] }
        : verifyTransactionBytes(bytes, expectation, {
            decisionId: decision.id,
            owner: session.accountId,
            ownerEvm: session.evmAddress ?? "",
            allowedSpenders: [routerV1],
            allowedContracts: [routerV1],
          });
    if (!verdict.ok) {
      console.warn("Transaction bytes refused", verdict.problems);
      setOverlay({ state: "refused", refusalText: REFUSAL_TEXT.tx_mismatch });
      throw new FlowStop();
    }

    setOverlay({ state: "waiting" });
    if (signingPath === "sign_then_submit") {
      const signatureMap = await signTransactionBytes(accountId, bytes);
      if (Date.now() / 1000 > built.validUntil) {
        setOverlay({ state: "timeout" });
        throw new FlowStop();
      }
      setOverlay({ state: "rechecking" });
      return settle(await submitSignature(built.step.id, { signatureMap }));
    }
    await signAndExecuteBytes(accountId, bytes);
    if (built.step.txId === null) throw new Error("Built step has no transaction ID");
    setOverlay({ state: "sending", note: WALLET_SENT_NOTE });
    return settle(await recordWalletSubmitted(built.step.id, { txId: built.step.txId }));
  }

  async function handleSign(): Promise<void> {
    if (wallet.kind !== "connected" || path === null) return;
    setProblem(null);
    try {
      let result = await signOneStep(wallet.wallet.accountId, path);
      setDecision(result.decision);
      while (result.next !== null) {
        result = await signOneStep(wallet.wallet.accountId, path);
        setDecision(result.decision);
      }
      setOverlay(null);
    } catch (cause) {
      if (cause instanceof FlowStop) return;
      if (isWalletRejection(cause)) return setOverlay({ state: "declined" });
      setOverlay(null);
      if (cause instanceof ApiError && cause.status === 422) return void refresh();
      setProblem(cause instanceof ApiError || cause instanceof WalletError ? cause.message : COPY.sourceDown);
      console.error("Signing flow stopped", cause);
    }
  }

  if (overlay === null && isReceiptState(decision.state)) {
    return <Receipt view={toReceiptView(decision, finding)} backHref={INBOX_HREF} />;
  }

  const canSign = path !== null && !view.readOnly && overlay === null && view.state === "ready" && session.accountId === finding.accountId;
  const walletNote = (
    <>
      {wallet.kind === "unconfigured" ? <p>{COPY.walletUnconfigured}</p> : null}
      {wallet.kind === "disconnected" ? (
        <p>
          <Link href="/connect" className={styles.link}>
            {COPY.connectWallet}
          </Link>
        </p>
      ) : null}
      {wallet.kind === "connected" && !onRequiredNetwork(wallet.wallet) ? <p>Switch your wallet to Hedera testnet.</p> : null}
      {wallet.kind === "connected" && onRequiredNetwork(wallet.wallet) && path === null ? <p>This wallet can&apos;t sign what Rell needs. Use HashPack.</p> : null}
      {problem !== null ? <p role="alert">{problem}</p> : null}
    </>
  );

  return <ApproveSheet view={view} cancelHref={INBOX_HREF} walletNote={walletNote} {...(canSign ? { onSign: () => void handleSign() } : {})} />;
}

export function ApproveScreen({ decisionId }: { decisionId: string }): ReactNode {
  const { resource, reload } = useResource((signal) => loadDecision(decisionId, signal));

  return (
    <SheetScreen>
      {resource.status === "ready" && resource.data !== null ? (
        <DecisionFlow loaded={resource.data} />
      ) : (
        <SheetPlaceholder network="testnet" label="Approve">
          {resource.status === "loading" ? <StateMessage text={COPY.checkLoading} tone="loading" asHeading /> : null}
          {resource.status === "signed_out" ? (
            <StateMessage text={COPY.connectWallet} asHeading>
              <div>
                <ButtonLink href="/connect">{COPY.connect}</ButtonLink>
              </div>
            </StateMessage>
          ) : null}
          {resource.status === "ready" && resource.data === null ? <StateMessage text={`No proposal ${decisionId}.`} asHeading /> : null}
          {resource.status === "down" ? (
            <StateMessage text={COPY.sourceDown} tone="problem" asHeading>
              <div>
                <Button variant="secondary" onClick={reload}>
                  {COPY.checkAgain}
                </Button>
              </div>
            </StateMessage>
          ) : null}
        </SheetPlaceholder>
      )}
    </SheetScreen>
  );
}
