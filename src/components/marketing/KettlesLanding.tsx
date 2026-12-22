import { LANDING_FAQS } from "@/lib/landing-faq";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { Dock, Hero } from "@/components/marketing/landing-hero";
import { Cost, DataUse, Desktop, How, Idle, Price, VisitDraft } from "@/components/marketing/landing-sections";
import { Questions } from "@/components/marketing/Questions";
import { VisitProvider } from "@/components/marketing/visit-session";

/**
 * The page runs one session. The hero starts it, the dock carries it down the
 * page, and the last section prints it as an invoice draft.
 */
export function KettlesLanding() {
  return (
    <MarketingFrame>
      <VisitProvider>
        <main>
          <Hero />
          <Cost />
          <How />
          <Idle />
          <Desktop />
          <DataUse />
          <Price />
          <Questions title="Questions" items={LANDING_FAQS} />
          <VisitDraft />
        </main>
        <Dock />
      </VisitProvider>
    </MarketingFrame>
  );
}

export default KettlesLanding;
