"use client";

import type { CheckResult, Network } from "@rell/core";
import { useCallback, useEffect, useState } from "react";
import { ApiError, getCheck } from "./api";
import { probeAccount } from "./mirror";

export type CheckState =
  | { status: "loading" }
  | { status: "ready"; result: CheckResult }
  | { status: "not_found" }
  | { status: "invalid" }
  | { status: "down" };

function isAbort(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === "AbortError";
}

async function loadCheck(accountId: string, network: Network, signal: AbortSignal): Promise<CheckState> {
  try {
    const result = await getCheck(accountId, network, signal);
    if (!result.exists) return { status: "not_found" };
    if (result.sources.account === "down") return { status: "down" };
    return { status: "ready", result };
  } catch (cause) {
    if (isAbort(cause)) throw cause;
    if (!(cause instanceof ApiError)) throw cause;
    if (cause.code === "not_found") return { status: "not_found" };
    if (cause.code === "invalid_account") return { status: "invalid" };
    if (cause.code === "unreachable") {
      const presence = await probeAccount(accountId, network, signal);
      if (presence === "missing") return { status: "not_found" };
    }
    return { status: "down" };
  }
}

export function useCheck(accountId: string, network: Network): { state: CheckState; retry: () => void } {
  const [state, setState] = useState<CheckState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadCheck(accountId, network, controller.signal).then(setState, (cause: unknown) => {
      if (isAbort(cause)) return;
      console.error("Check failed", cause);
      setState({ status: "down" });
    });
    return () => controller.abort();
  }, [accountId, network, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  return { state, retry };
}
