import Link from "next/link";
import { BETA_OFFER, CATEGORY_PRICES, INCLUDED_NOW, NOT_FOR_SALE, PRICING_FAQS } from "@/lib/marketing-offer";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { Questions } from "@/components/marketing/Questions";

export function PricingPage() {
  return (
    <MarketingFrame>
      <main>
        <header className="k-wrap k-page-head">
          <h1 className="k-h1">Free while Kettles is in beta.</h1>
          <p className="k-lede">
            There&apos;s one offer, and it has everything that ships today. No card, no trial clock, no better version
            behind a second price.
          </p>
        </header>

        <section className="k-inverse">
          <div className="k-wrap k-split items-center py-[clamp(48px,6vw,88px)]">
            <div className="grid justify-items-start gap-8">
              <p className="k-fig text-[157.9px] leading-[0.8] sm:text-[210.5px]">${BETA_OFFER.priceUsd}</p>
              <div className="k-cta">
                <Link href="/auth" className="k-btn">
                  Start free
                </Link>
                <span className="k-small">No card required.</span>
              </div>
            </div>
            <ul className="k-list" data-cols="">
              {INCLUDED_NOW.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="k-section">
          <div className="k-wrap k-split">
            <h2 className="k-h2">What you won&apos;t find</h2>
            <dl className="k-defs">
              {NOT_FOR_SALE.map((item) => (
                <div key={item.title}>
                  <dt>{item.title}</dt>
                  <dd className="k-text">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="pb-[var(--section)]">
          <div className="k-wrap">
            <h2 className="k-h2">What others charge</h2>
            <p className="k-text mt-5">
              Harvest, Toggl and Clockify prices come from their own pages, read in December 2026. Check them again
              before you decide.
            </p>
            <div className="mt-10 overflow-x-auto" tabIndex={0} role="region" aria-label="Price comparison">
              <table className="k-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Published price</th>
                    <th scope="col">What that means for one freelancer</th>
                  </tr>
                </thead>
                <tbody>
                  <tr data-on="">
                    <th scope="row">Kettles</th>
                    <td>$0 during beta. No card.</td>
                    <td>The hours match the task, and a draft is ready to paste.</td>
                  </tr>
                  {CATEGORY_PRICES.map((row) => (
                    <tr key={row.name}>
                      <th scope="row">
                        <a href={row.source} className="k-link" rel="noreferrer">
                          {row.name}
                        </a>
                      </th>
                      <td>{row.price}</td>
                      <td>{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <Questions title="Pricing questions" items={PRICING_FAQS} />
      </main>
    </MarketingFrame>
  );
}
