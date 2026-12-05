import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NotifyScreen } from "./notify-screen";

export const metadata: Metadata = { title: "Telegram notices · Rell" };

export default function NotifyPage(): ReactNode {
  return <NotifyScreen />;
}
