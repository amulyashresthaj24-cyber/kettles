"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FEATURE_CHAPTERS } from "@/lib/marketing-offer";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import {
  BoardScreen,
  CalendarScreen,
  DesktopScene,
  FocusScreen,
  PrivacyScreen,
  ProjectsScreen,
  ReportScreen,
  TimerScreen,
} from "@/components/marketing/screens";

const SCREENS: Record<string, () => JSX.Element> = {
  timer: TimerScreen,
  projects: ProjectsScreen,
  tasks: BoardScreen,
  focus: FocusScreen,
  calendar: CalendarScreen,
  reports: ReportScreen,
  desktop: () => <DesktopScene />,
  privacy: PrivacyScreen,
};

export function FeaturesPage() {
  const [active, setActive] = useState(FEATURE_CHAPTERS[0].id);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: "-40% 0px -60% 0px" }
    );
    for (const { id } of FEATURE_CHAPTERS) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  // On phones the index is a strip that scrolls sideways. Keep the current name in it.
  useEffect(() => {
    const strip = document.querySelector<HTMLElement>(".k-index");
    const link = strip?.querySelector<HTMLElement>(`[href="#${active}"]`);
    if (strip && link && strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({ left: link.offsetLeft - 20, behavior: "auto" });
    }
  }, [active]);

  return (
    <MarketingFrame>
      <main>
        <header className="k-wrap k-page-head">
          <h1 className="k-h1">The whole product, one job at a time.</h1>
          <p className="k-lede">
            Kettles is for one freelancer with more than one client. Pick the task, let the time stay on it, and send
            the hours as a draft.
          </p>
        </header>

        <div className="k-wrap k-tour">
          <nav className="k-index" aria-label="Features">
            {FEATURE_CHAPTERS.map((chapter) => (
              <a key={chapter.id} href={`#${chapter.id}`} aria-current={active === chapter.id ? "true" : undefined}>
                {chapter.kicker}
              </a>
            ))}
          </nav>
          <div>
            {FEATURE_CHAPTERS.map((chapter) => {
              const Picture = SCREENS[chapter.id];
              return (
                <section key={chapter.id} id={chapter.id} className="k-chapter">
                  <h2 className="k-h2">{chapter.title}</h2>
                  <p className="k-lede mt-5 max-w-[34em]">{chapter.body}</p>
                  {Picture && (
                    <div className="mt-10">
                      <Picture />
                    </div>
                  )}
                  <ul className="k-list mt-10">
                    {chapter.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>

        <section className="k-section k-inverse mt-[var(--section)]">
          <div className="k-wrap grid justify-items-start gap-7">
            <h2 className="k-h2 max-w-[15em]">Track one real client this week and see what the draft says.</h2>
            <div className="k-cta">
              <Link href="/auth" className="k-btn">
                Start free
              </Link>
              <Link href="/pricing" className="k-link font-semibold">
                About the price
              </Link>
            </div>
          </div>
        </section>
      </main>
    </MarketingFrame>
  );
}
