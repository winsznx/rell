import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ActivityScreen } from "./activity-screen";

export const metadata: Metadata = { title: "Activity · Rell" };

export default function ActivityPage(): ReactNode {
  return <ActivityScreen />;
}
