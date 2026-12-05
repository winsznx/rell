import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LimitsScreen } from "./limits-screen";

export const metadata: Metadata = { title: "Your limits · Rell" };

export default function LimitsPage(): ReactNode {
  return <LimitsScreen />;
}
