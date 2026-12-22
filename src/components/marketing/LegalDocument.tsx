import type { ReactNode } from "react";
import Link from "next/link";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";

export type LegalSection = {
  id: string;
  title: string;
  body: ReactNode;
};

type LegalDocumentProps = {
  title: string;
  description: string;
  lastUpdated: string;
  sections: LegalSection[];
  /** Path of the other legal doc for cross-link (e.g. /legal/terms) */
  relatedHref: string;
  relatedLabel: string;
};

export function LegalDocument({
  title,
  description,
  lastUpdated,
  sections,
  relatedHref,
  relatedLabel,
}: LegalDocumentProps) {
  return (
    <MarketingFrame>
      <main className="k-legal">
        <h1 className="k-h2">{title}</h1>
        <p className="k-lede mt-5 max-w-[34em]">{description}</p>
        <p className="k-small mt-4">
          Last updated <time dateTime={lastUpdated}>{formatDate(lastUpdated)}</time>
        </p>

        <nav aria-label="On this page" className="k-box mt-10 p-6">
          <p className="font-bold">On this page</p>
          <ol className="mt-3 grid list-inside list-decimal gap-x-8 gap-y-1.5 sm:grid-cols-2">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="k-link decoration-transparent">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            <div className="k-legal-body">{section.body}</div>
          </section>
        ))}

        <p className="mt-16 flex flex-wrap gap-x-6 gap-y-2 border-t-2 border-[color:var(--ink)] pt-6">
          <a href="mailto:privacy@kettles.app" className="k-link">
            privacy@kettles.app
          </a>
          <Link href={relatedHref} className="k-link">
            {relatedLabel}
          </Link>
        </p>
      </main>
    </MarketingFrame>
  );
}

function formatDate(iso: string) {
  try {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}
