"use client";

import Image from "next/image";
import Link from "next/link";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { ArrowRight, Check } from "@/components/marketing/icons";
import { FEATURE_CHAPTERS } from "@/lib/marketing-offer";

export function FeaturesPage() {
  return (
    <MarketingFrame>
      <article>
        <header className="mx-auto max-w-[1180px] px-6 pb-10 pt-[clamp(112px,14vh,152px)]">
          <p className="k-mono text-[12px] font-medium uppercase tracking-[0.16em] text-[var(--k-accent2)]">Features</p>
          <div className="mt-4 grid items-end gap-8 lg:grid-cols-12">
            <h1 className="max-w-[14ch] text-[clamp(40px,5.4vw,68px)] font-bold leading-[1.02] tracking-[-0.04em] text-[var(--k-ink)] lg:col-span-7">
              The whole product, one job at a time.
            </h1>
            <p className="k-lede lg:col-span-5 lg:pb-2">
              Kettles is a time tracker for a freelancer with more than one client. Pick the task, let the minutes lock to it, and send the hours as a draft.
            </p>
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/auth" className="k-press inline-flex w-fit items-center gap-2 rounded-full bg-[var(--k-accent)] px-5 py-3 text-[15px] font-semibold text-white hover:bg-[var(--k-accent-h)]">
              Start free <ArrowRight size={16} weight="bold" />
            </Link>
            <Link href="/pricing" className="inline-flex w-fit items-center gap-1.5 px-2 text-[15px] font-medium text-[var(--k-muted)] transition-colors duration-fast hover:text-[var(--k-ink)]">
              See what it costs <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </header>

        <div className="sticky top-16 z-30 border-y border-[var(--k-line)] bg-[color:color-mix(in_srgb,var(--k-bg)_90%,transparent)] backdrop-blur-md">
          <nav aria-label="Feature chapters" className="mx-auto flex max-w-[1180px] gap-2 overflow-x-auto px-6 py-3">
            {FEATURE_CHAPTERS.map((chapter) => (
              <a
                key={chapter.id}
                href={`#${chapter.id}`}
                className="shrink-0 rounded-full border border-[var(--k-line)] px-3 py-1.5 text-[13px] font-medium text-[var(--k-ink2)] transition-colors duration-fast hover:border-[var(--k-line3)] hover:text-[var(--k-ink)]"
              >
                <span className="k-mono mr-2 text-[11px] text-[var(--k-faint)]">{chapter.index}</span>
                {chapter.kicker}
              </a>
            ))}
          </nav>
        </div>

        <section className="mx-auto max-w-[1180px] px-6 py-16">
          <figure className="overflow-hidden rounded-3xl border border-[var(--k-line)] bg-[var(--k-card)] shadow-[0_30px_70px_-28px_rgba(0,0,0,0.55)]">
            <Image
              src="/images/dashboard-shot.png"
              alt="Kettles dashboard with tracked time, today's tasks, and project totals"
              width={2507}
              height={1343}
              className="h-auto w-full"
              priority
              sizes="(max-width: 1180px) 100vw, 1180px"
            />
            <figcaption className="flex items-center justify-between gap-4 border-t border-[var(--k-line)] px-5 py-3 text-[12px] text-[var(--k-muted)]">
              <span className="k-mono uppercase tracking-[0.12em]">Dashboard</span>
              <span>Tasks, brews, and billing in one workspace</span>
            </figcaption>
          </figure>
        </section>

        {FEATURE_CHAPTERS.map((chapter) => (
          <section key={chapter.id} id={chapter.id} className="border-t border-[var(--k-line)]">
            <div className="mx-auto grid max-w-[1180px] gap-10 px-6 py-[clamp(56px,7vw,88px)] lg:grid-cols-12">
              <div className="lg:col-span-5 lg:sticky lg:top-36 lg:self-start">
                <p className="k-mono text-[12px] uppercase tracking-[0.16em] text-[var(--k-accent2)]">
                  {chapter.index} — {chapter.kicker}
                </p>
                <h2 className="k-h2 mt-3 max-w-[16ch]">{chapter.title}</h2>
              </div>
              <div className="lg:col-span-7">
                <p className="text-[17px] leading-[1.6] text-[var(--k-ink2)]">{chapter.body}</p>
                <ul className="mt-8 divide-y divide-[var(--k-line)] border-y border-[var(--k-line)]">
                  {chapter.points.map((point) => (
                    <li key={point} className="flex gap-3 py-4 text-[15px] leading-relaxed text-[var(--k-muted)]">
                      <Check size={16} weight="bold" className="mt-1 shrink-0 text-[var(--k-accent2)]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ))}

        <section className="border-t border-[var(--k-line)]">
          <div className="mx-auto flex max-w-[1180px] flex-col items-start gap-6 px-6 py-[clamp(72px,8vw,112px)] sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[28ch]">
              <h2 className="k-h2">Ready when the kettle is.</h2>
              <p className="mt-4 k-lede">Free during beta. The hours you track stay yours.</p>
            </div>
            <div className="flex flex-col gap-3 sm:items-end">
              <Link href="/auth" className="k-press inline-flex items-center gap-2 rounded-full bg-[var(--k-accent)] px-5 py-3 text-[15px] font-semibold text-white hover:bg-[var(--k-accent-h)]">
                Start free <ArrowRight size={16} weight="bold" />
              </Link>
              <Link href="/pricing" className="text-[14px] font-medium text-[var(--k-muted)] hover:text-[var(--k-ink)]">
                Read the pricing page
              </Link>
            </div>
          </div>
        </section>
      </article>
    </MarketingFrame>
  );
}
