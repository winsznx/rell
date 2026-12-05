import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isAccountId } from "@/lib/account-id";
import { ConnectScreen } from "./connect-screen";

interface ConnectPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const metadata: Metadata = { title: "Connect · Rell" };

export default async function ConnectPage({ searchParams }: ConnectPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const account = typeof query["account"] === "string" && isAccountId(query["account"]) ? query["account"] : null;
  return <ConnectScreen checkedAccount={account} />;
}
