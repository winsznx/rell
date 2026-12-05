import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ApproveScreen } from "./approve-screen";

interface ApprovePageProps {
  params: Promise<{ decisionId: string }>;
}

export const metadata: Metadata = { title: "Approve · Rell" };

export default async function ApprovePage({ params }: ApprovePageProps): Promise<ReactNode> {
  const { decisionId } = await params;
  const id = decodeURIComponent(decisionId);
  return <ApproveScreen key={id} decisionId={id} />;
}
