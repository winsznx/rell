"use client";

import type { Decision, Finding } from "@rell/core";
import { useCallback, useEffect, useState } from "react";
import { ApiError, listDecisions } from "./api";

export type DecisionLoad =
  | { status: "loading" }
  | { status: "ready"; decision: Decision; finding: Finding }
  | { status: "signed_out" }
  | { status: "missing" }
  | { status: "down" };

function isAbort(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === "AbortError";
}

async function loadDecision(decisionId: string, signal: AbortSignal): Promise<DecisionLoad> {
  try {
    const { decisions, findings } = await listDecisions(signal);
    const decision = decisions.find((entry) => entry.id === decisionId);
    const finding = decision === undefined ? undefined : findings.find((entry) => entry.id === decision.findingId);
    if (decision === undefined || finding === undefined) return { status: "missing" };
    return { status: "ready", decision, finding };
  } catch (cause) {
    if (isAbort(cause)) throw cause;
    if (cause instanceof ApiError && (cause.code === "not_owner" || cause.code === "unauthorized" || cause.status === 401)) return { status: "signed_out" };
    if (cause instanceof ApiError) return { status: "down" };
    throw cause;
  }
}

export function useDecision(decisionId: string): { load: DecisionLoad; retry: () => void } {
  const [load, setLoad] = useState<DecisionLoad>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadDecision(decisionId, controller.signal).then(setLoad, (cause: unknown) => {
      if (isAbort(cause)) return;
      console.error("Loading the decision failed", cause);
      setLoad({ status: "down" });
    });
    return () => controller.abort();
  }, [decisionId, attempt]);

  const retry = useCallback(() => {
    setLoad({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  return { load, retry };
}
