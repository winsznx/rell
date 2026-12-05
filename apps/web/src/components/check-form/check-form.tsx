"use client";

import type { Network } from "@rell/core";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FormEvent, ReactNode } from "react";
import { checkHref, isAccountId } from "@/lib/account-id";
import { COPY } from "@/lib/copy";
import { Button } from "../button/button";
import { Field } from "../field/field";

interface CheckFormProps {
  network: Network;
  defaultValue?: string;
  initialError?: boolean;
  label?: string;
  hideLabel?: boolean;
  hint?: string;
}

export function CheckForm({
  network,
  defaultValue = "",
  initialError = false,
  label = "Account ID",
  hideLabel = false,
  hint,
}: CheckFormProps): ReactNode {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(initialError ? COPY.invalidAccount : null);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("accountId") ?? "").trim();
    if (!isAccountId(value)) {
      setError(COPY.invalidAccount);
      return;
    }
    setError(null);
    startTransition(() => router.push(checkHref(value, network)));
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending}>
      <Field
        label={label}
        hideLabel={hideLabel}
        {...(hint === undefined ? {} : { hint })}
        name="accountId"
        defaultValue={defaultValue}
        placeholder="0.0.1234567"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        mono
        error={error}
        trailing={
          <Button type="submit" size="compact" disabled={pending}>
            Check my account
          </Button>
        }
      />
    </form>
  );
}
