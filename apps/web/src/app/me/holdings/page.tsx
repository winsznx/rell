import type { Metadata } from "next";
import type { ReactNode } from "react";
import { HoldingsScreen } from "./holdings-screen";

export const metadata: Metadata = { title: "Holdings · Rell" };

export default function HoldingsPage(): ReactNode {
  return <HoldingsScreen />;
}
