import { defang, renderRefusal } from "@rell/core";
import type { CheckResult } from "@rell/core";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Faq } from "@/components/landing/faq";
import { FinalBlock } from "@/components/landing/final-block";
import { Hero } from "@/components/landing/hero";
import { HeroStage } from "@/components/landing/hero-stage";
import { HowItRuns } from "@/components/landing/how-it-runs";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { PartnerStrip } from "@/components/landing/partner-strip";
import { RefusalSection } from "@/components/landing/refusal-section";
import { ThreeCards } from "@/components/landing/three-cards";
import styles from "@/components/landing/landing.module.css";
import { checkHref } from "@/lib/account-id";
import { auditSummary } from "@/lib/audit-summary";
import { toFindingView } from "@/lib/finding-view";
import { landingCheck } from "@/lib/saved-check";

function lureRefusal(check: CheckResult): { title: string; text: string } | null {
  for (const finding of check.findings) {
    if (finding.refusal?.code === "lure" && finding.data.kind === "airdrop") {
      return { title: defang(finding.data.token.name), text: renderRefusal(finding.refusal) };
    }
  }
  return null;
}

export default async function LandingPage(): Promise<ReactNode> {
  await connection();
  const check = landingCheck();
  const audit = await auditSummary();
  const views = check.findings.map(toFindingView);
  const refusal = lureRefusal(check);

  return (
    <div className={styles.page}>
      <LandingHeader appHref={checkHref(check.accountId, check.network)} />
      <main>
        <div className={styles.container}>
          <Hero />
          <HeroStage check={check} views={views} lureName={refusal?.title ?? null} />
          <PartnerStrip />
          <HowItRuns audit={audit} />
          <ThreeCards check={check} views={views} />
          <RefusalSection refusal={refusal} />
          <Faq />
          <FinalBlock />
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
