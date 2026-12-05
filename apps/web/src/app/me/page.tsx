import type { Metadata } from "next";
import type { ReactNode } from "react";
import { InboxScreen } from "./inbox-screen";

export const metadata: Metadata = { title: "Findings · Rell" };

export default function InboxPage(): ReactNode {
  return <InboxScreen />;
}
