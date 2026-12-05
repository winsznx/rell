"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "./api";

export type Resource<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "signed_out" }
  | { status: "down"; error: ApiError | null };

function isAbort(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === "AbortError";
}

function failureOf<T>(cause: unknown): Resource<T> {
  if (cause instanceof ApiError && (cause.status === 401 || cause.code === "unauthorized" || cause.code === "not_owner")) {
    return { status: "signed_out" };
  }
  if (cause instanceof ApiError) return { status: "down", error: cause };
  console.error("Request failed", cause);
  return { status: "down", error: null };
}

/**
 * Loads one API resource with abort on unmount. Callers remount with a `key` when their inputs change.
 * `replace` lets an action that already returned fresh data update the view without a second request.
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>): {
  resource: Resource<T>;
  reload: () => void;
  replace: (data: T) => void;
} {
  const [resource, setResource] = useState<Resource<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => setResource({ status: "ready", data }),
      (cause: unknown) => {
        if (!isAbort(cause)) setResource(failureOf<T>(cause));
      },
    );
    return () => controller.abort();
    // Inputs are fixed per mount (callers remount with a key); the attempt counter drives reloads.
  }, [attempt]);

  const reload = useCallback(() => {
    setResource({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  const replace = useCallback((data: T) => setResource({ status: "ready", data }), []);

  return { resource, reload, replace };
}
