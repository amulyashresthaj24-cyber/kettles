"use client";

import { useState } from "react";
import Link from "next/link";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { ArrowRight, Check, Plus } from "@/components/marketing/icons";
import {
  BETA_OFFER,
  CATEGORY_PRICES,
  INCLUDED_NOW,
  NOT_FOR_SALE,
  PRICING_FAQS,
} from "@/lib/marketing-offer";

export function PricingPage() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <MarketingFrame>
      <article>
        <header className="mx-auto max-w-[1180px] px-6 pb-6 pt-[clamp(112px,14vh,152px)]">
          <p className="k-mono text-[12px] font-medium uppercase tracking-[0.16em] text-[var(--k-accent2)]">Pricing</p>
          <div className="mt-4 grid items-end gap-8 lg:grid-cols-12">
            <h1 className="max-w-[13ch] text-[clamp(40px,5.4vw,68px)] font-bold leading-[1.02] tracking-[-0.04em] text-[var(--k-ink)] lg:col-span-7">
              Free while Kettles is in beta.
            </h1>
            <p className="k-lede lg:col-span-5 lg:pb-2">
              One offer. Everything that ships today is included. No card, no trial clock, and no second column hiding the ledger.
            </p>
          </div>
        </header>

        <section className="mx-auto grid max-w-[1180px] gap-6 px-6 py-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-3xl border border-[var(--k-line)] bg-[var(--k-card)] p-8 lg:col-span-5 lg:p-10">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[var(--k-accent2)]">{BETA_OFFER.name}</p>
              <p className="mt-6 flex items-end gap-3">
                <span className="k-mono text-[72px] font-semibold leading-none tracking-[-0.04em] text-[var(--k-ink)]">
                  ${BETA_OFFER.priceUsd}
                </span>
                <span className="mb-2 text-[14px] text-[var(--k-muted)]">{BETA_OFFER.cadence}</span>
              </p>
              <p className="mt-4 max-w-[28ch] text-[15px] leading-relaxed text-[var(--k-muted)]">
                No client cap and no feature gate on the work you can track today.
              </p>
            </div>
            <div className="mt-10">
              <Link href="/auth" className="k-press inline-flex items-center gap-2 rounded-full bg-[var(--k-accent)] px-5 py-3 text-[15px] font-semibold text-white hover:bg-[var(--k-accent-h)]">
                Start free <ArrowRight size={16} weight="bold" />
              </Link>
              <p className="mt-3 text-[12px] text-[var(--k-faint)]">No card required</p>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--k-line)] bg-[var(--k-bg2)] p-8 lg:col-span-7 lg:p-10">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[var(--k-muted)]">Included now</h2>
            <ul className="mt-6 grid gap-x-8 sm:grid-cols-2">
              {INCLUDED_NOW.map((item) => (
                <li key={item} className="flex gap-3 border-t border-[var(--k-line)] py-3.5 text-[14.5px] leading-snug text-[var(--k-ink2)]">
                  <Check size={15} weight="bold" className="mt-0.5 shrink-0 text-[var(--k-accent2)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-[var(--k-line)]">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-6 py-[clamp(64px,7vw,96px)] lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="k-h2">What this plan is not.</h2>
              <p className="mt-4 k-lede">Said here so the $0 does not imply a checkout we cannot run.</p>
            </div>
            <dl className="divide-y divide-[var(--k-line)] border-y border-[var(--k-line)] lg:col-span-8">
              {NOT_FOR_SALE.map((item) => (
                <div key={item.title} className="grid gap-2 py-6 sm:grid-cols-[14rem_1fr] sm:gap-8">
                  <dt className="text-[16px] font-semibold text-[var(--k-ink)]">{item.title}</dt>
                  <dd className="text-[15px] leading-relaxed text-[var(--k-muted)]">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-t border-[var(--k-line)] bg-[var(--k-bg2)]">
          <div className="mx-auto max-w-[1180px] px-6 py-[clamp(64px,7vw,96px)]">
            <div className="max-w-[46ch]">
              <h2 className="k-h2">What the category charges.</h2>
              <p className="mt-4 k-lede">
                These are Harvest, Toggl, and Clockify prices from their own pages, read December 2026. They are not a Kettles plan. Recheck them before you quote a number.
              </p>
            </div>
            <div className="mt-10 overflow-x-auto rounded-3xl border border-[var(--k-line)] bg-[var(--k-card)]">
              <table className="w-full min-w-[720px] text-left">
                <caption className="sr-only">Published prices from Harvest, Toggl Track, and Clockify as of December 2026, next to Kettles during beta</caption>
                <thead>
                  <tr className="border-b border-[var(--k-line)] text-[12px] uppercase tracking-[0.12em] text-[var(--k-faint)]">
                    <th scope="col" className="px-6 py-4 font-semibold">Product</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Published price</th>
                    <th scope="col" className="px-6 py-4 font-semibold">What a freelancer feels</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[var(--k-line)] bg-[var(--k-tint)]">
                    <th scope="row" className="px-6 py-5 align-top text-[15px] font-semibold text-[var(--k-ink)]">Kettles</th>
                    <td className="px-6 py-5 align-top text-[14.5px] text-[var(--k-ink2)]">$0 during beta. No card.</td>
                    <td className="px-6 py-5 align-top text-[14.5px] leading-relaxed text-[var(--k-muted)]">The hours match the task, and a draft is ready to paste.</td>
                  </tr>
                  {CATEGORY_PRICES.map((row) => (
                    <tr key={row.name} className="border-b border-[var(--k-line)] last:border-b-0">
                      <th scope="row" className="px-6 py-5 align-top text-[15px] font-semibold text-[var(--k-ink)]">
                        <a href={row.source} className="underline-offset-2 hover:underline" rel="noreferrer">
                          {row.name}
                        </a>
                      </th>
                      <td className="px-6 py-5 align-top text-[14.5px] leading-relaxed text-[var(--k-ink2)]">{row.price}</td>
                      <td className="px-6 py-5 align-top text-[14.5px] leading-relaxed text-[var(--k-muted)]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="border-t border-[var(--k-line)]">
          <div className="mx-auto max-w-[760px] px-6 py-[clamp(64px,7vw,96px)]">
            <h2 className="k-h2 text-center">Pricing questions</h2>
            <div className="mt-10 flex flex-col gap-3">
              {PRICING_FAQS.map(([question, answer], index) => {
                const isOpen = open === index;
                return (
                  <div key={question} className="overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[var(--k-card)]">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : index)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="text-[15px] font-semibold text-[var(--k-ink)]">{question}</span>
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[var(--k-line2)] text-[var(--k-muted)] transition-transform duration-fast ${isOpen ? "rotate-45 text-[var(--k-accent2)]" : ""}`}>
                        <Plus size={14} weight="bold" />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-[var(--k-line)] px-5 pb-5 pt-3">
                        <p className="text-[14.5px] leading-relaxed text-[var(--k-muted)]">{answer}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </article>
    </MarketingFrame>
  );
}
