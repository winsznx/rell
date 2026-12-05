import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { isAccountId, parseNetwork } from "@/lib/account-id";
import { CheckView } from "./check-view";
import { InvalidAccount } from "./invalid-account";

interface CheckPageProps {
  params: Promise<{ accountId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: CheckPageProps): Promise<Metadata> {
  const { accountId } = await params;
  const id = decodeURIComponent(accountId);
  return { title: isAccountId(id) ? `${id} · Rell` : "Rell" };
}

export default async function CheckPage({ params, searchParams }: CheckPageProps): Promise<ReactNode> {
  const [{ accountId }, query] = await Promise.all([params, searchParams]);
  const id = decodeURIComponent(accountId);
  const network = parseNetwork(query["network"]);
  const valid = isAccountId(id);

  return (
    <AppShell accountId={valid ? id : null} network={network} active="findings">
      {valid ? <CheckView key={`${id}-${network}`} accountId={id} network={network} /> : <InvalidAccount input={id} network={network} />}
    </AppShell>
  );
}
