import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { Screen } from "@/components/screen/screen";
import { StateMessage } from "@/components/state-message/state-message";

export default function AuditLoading(): ReactNode {
  return (
    <PublicFrame>
      <Screen title="Audit trail" network="testnet" readOnly={false}>
        <StateMessage text="Reading the audit topic" tone="loading" />
      </Screen>
    </PublicFrame>
  );
}
