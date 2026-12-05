import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isAccountId, parseNetwork } from "@/lib/account-id";
import { ReviewScreen } from "./review-screen";

interface ReviewPageProps {
  params: Promise<{ accountId: string; findingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const metadata: Metadata = { title: "Preview · Rell" };

export default async function ReviewPage({ params, searchParams }: ReviewPageProps): Promise<ReactNode> {
  const [{ accountId, findingId }, query] = await Promise.all([params, searchParams]);
  const id = decodeURIComponent(accountId);
  if (!isAccountId(id)) notFound();
  const network = parseNetwork(query["network"]);
  const candidateId = typeof query["candidate"] === "string" ? query["candidate"] : null;
  return (
    <ReviewScreen
      key={`${id}-${network}-${findingId}`}
      accountId={id}
      network={network}
      findingId={decodeURIComponent(findingId)}
      candidateId={candidateId}
    />
  );
}
