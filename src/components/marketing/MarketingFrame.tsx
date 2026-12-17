"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BeamsBackground } from "@/components/ui/beams-background";
import { List, X } from "@/components/marketing/icons";
import "./landing.css";

const NAV = [
  { label: "Features", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "How it works", href: "/#how" },
  { label: "FAQ", href: "/#faq" },
] as const;

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 384.43 119.83" className={className} role="img" aria-label="Kettles">
      <g>
        <rect fill="var(--k-steam)" x="48.83" y="16.27" width="17.77" height="41.08" transform="translate(94.53 -20.91) rotate(90)" />
        <rect fill="var(--k-steam)" x="48.83" y="51.82" width="17.77" height="41.08" transform="translate(130.08 14.64) rotate(90)" />
        <rect fill="var(--k-steam)" x="51.95" y="66.48" width="11.53" height="41.08" transform="translate(144.74 29.3) rotate(90)" />
        <polygon fill="var(--k-accent2)" points="37.49 63.48 60.17 45.7 101.25 45.7 101.25 63.48 37.49 63.48" />
      </g>
      <g fill="currentColor">
        <path d="M151.04,55.64l17.37-20.01h-15.11l-15.77,18.56v-18.56h-12.86v46.38h12.86v-12.05l4.64-5.17h.13l11.26,17.22h15.77l-18.29-26.37Z" />
        <path d="M200.67,68.96v-.63c0-2.69-.22-4.96-.66-6.78-2.54-9.63-8.47-14.45-17.76-14.45-5.21.09-9.59,1.85-13.11,5.31-3.54,3.45-5.3,7.74-5.3,12.83,0,4.4,1.67,8.46,5.04,12.19,3.35,3.71,8.16,5.58,14.43,5.58,6.74,0,12.3-3.86,16.71-11.6v-.13h-11.94c-1.41,1.76-2.89,2.66-4.43,2.66h-.47c-1.16,0-2.41-.35-3.7-1.03-1.39-.69-2.45-1.97-3.19-3.82v-.13h24.39ZM176.16,61.13c.73-2.69,2.89-4.04,6.49-4.04,1.26,0,2.5.31,3.71.92,1.32,1.09,1.98,2.1,1.98,3.02v.09h-12.19Z" />
        <path d="M226.51,57.56v-9.35h-9.91v-12.26h-13.24v12.26h-3.35v9.35h3.35v6.43c0,8.19,2.83,13.67,8.52,16.43,3.08,1.06,6.18,1.59,9.26,1.59h5.37v-9.1c-4.89-.25-7.69-.9-8.46-1.97-.97-1.34-1.45-2.77-1.45-4.3v-5.21l-5.48-3.86h15.39Z" />
        <path d="M254.73,48.21h-9.9v-12.26h-13.26v12.26h-3.35v9.35h3.35v6.43c0,8.19,2.83,13.67,8.52,16.43,3.1,1.06,6.18,1.59,9.28,1.59h5.36v-9.1c-4.87-.25-7.69-.9-8.44-1.97-.97-1.34-1.45-2.77-1.45-4.3v-5.24l-5.45-3.83h15.34v-9.35Z" />
        <path d="M258.05,35.63v46.38h13.26v-46.38h-13.26Z" />
        <path d="M310.33,68.96v-.63c0-2.69-.22-4.96-.66-6.78-2.54-9.63-8.46-14.45-17.76-14.45-5.21.09-9.59,1.85-13.11,5.31-3.54,3.45-5.3,7.74-5.3,12.83,0,4.4,1.67,8.46,5.04,12.19,3.35,3.71,8.16,5.58,14.45,5.58,6.72,0,12.3-3.86,16.69-11.6v-.13h-11.92c-1.42,1.76-2.91,2.66-4.45,2.66h-.46c-1.17,0-2.41-.35-3.71-1.03-1.39-.69-2.45-1.97-3.19-3.82v-.13h24.39ZM285.81,61.13c.73-2.69,2.89-4.04,6.49-4.04,1.26,0,2.5.31,3.71.92,1.32,1.09,2,2.1,2,3.02v.09h-12.2Z" />
        <path d="M339.25,64.71c-1.63-1.5-4.96-2.94-10.01-4.3-3.52-.78-5.3-1.53-5.3-2.26.25-1.15,1.04-1.72,2.39-1.72h.82c1.48,0,3.3.31,5.48.92l4.54,1.26c2.89-5.08,4.33-7.74,4.33-7.96-4.92-2.64-9.76-3.96-14.53-3.96h-1.56c-.92,0-2.08.09-3.48.26-7.27,1.69-10.91,5.53-10.91,11.52,0,1.81.47,3.54,1.39,5.17,1.54,2.48,4.89,4.39,10.01,5.77,4.65.88,6.99,1.94,6.99,3.17,0,.88-.98,1.34-2.95,1.34h-.82c-3.79,0-7.55-1-11.28-2.99h-.13c-.13.03-1.76,2.5-4.9,7.43v.13c5.21,3.45,10.95,5.17,17.19,5.17h1c1,0,2.3-.09,3.91-.26,7.27-1.53,10.91-5.37,10.91-11.52,0-2.98-1.03-5.37-3.08-7.16Z" />
      </g>
    </svg>
  );
}

function StartLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/auth"
      className={`k-press group inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--k-accent)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--k-accent-h)] ${className}`}
    >
      Start free
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-[15px] w-[15px] transition-transform duration-fast ease-out-soft group-hover:translate-x-0.5" aria-hidden>
        <path d="M4 10h12M12 6l4 4-4 4" />
      </svg>
    </Link>
  );
}

function MarketingNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--k-line)] bg-[color:color-mix(in_srgb,var(--k-bg)_86%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-6">
        <Link href="/" aria-label="Kettles home" className="inline-flex items-center">
          <Wordmark className="h-7 w-auto text-[var(--k-ink)]" />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-[14px] font-medium transition-colors duration-fast ease-out-soft ${
                  active
                    ? "bg-[var(--k-tint)] text-[var(--k-ink)]"
                    : "text-[var(--k-muted)] hover:text-[var(--k-ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/auth" className="hidden text-[14px] font-medium text-[var(--k-muted)] transition-colors duration-fast ease-out-soft hover:text-[var(--k-ink)] sm:inline">
            Sign in
          </Link>
          <StartLink className="hidden sm:inline-flex" />
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-[var(--k-line2)] text-[var(--k-ink)] md:hidden"
            aria-expanded={open}
            aria-controls="k-mobile-nav"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            {open ? <X size={18} weight="bold" /> : <List size={18} weight="bold" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="k-mobile-nav" className="border-t border-[var(--k-line)] bg-[var(--k-bg)] px-6 py-4 md:hidden" aria-label="Mobile">
          <div className="mx-auto flex max-w-[1180px] flex-col gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl px-3 py-3 text-[16px] font-medium text-[var(--k-ink)] hover:bg-[var(--k-surface-soft)]"
              >
                {item.label}
              </Link>
            ))}
            <Link href="/auth" className="rounded-xl px-3 py-3 text-[16px] font-medium text-[var(--k-ink)]">
              Sign in
            </Link>
            <StartLink className="mt-2 w-full" />
          </div>
        </nav>
      )}
    </header>
  );
}

function MarketingFooter() {
  const columns: [string, [string, string][]][] = [
    ["Product", [["Features", "/features"], ["Pricing", "/pricing"], ["How it works", "/#how"], ["Download", "/#download"]]],
    ["Product tour", [["Timer", "/features#timer"], ["Projects", "/features#projects"], ["Reports", "/features#reports"], ["Desktop", "/features#desktop"]]],
    ["Account", [["Sign in", "/auth"], ["Start free", "/auth"], ["FAQ", "/#faq"], ["Privacy notes", "/#security"]]],
    ["Legal", [["Privacy", "/legal/privacy"], ["Terms", "/legal/terms"]]],
  ];

  return (
    <footer className="relative z-10 border-t border-[var(--k-line)] bg-[var(--k-bg)]">
      <div className="mx-auto max-w-[1180px] px-6 pb-12 pt-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex min-h-[220px] flex-col justify-between gap-8 rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] p-8 lg:col-span-4">
            <div>
              <Wordmark className="h-7 w-auto text-[var(--k-ink)]" />
              <p className="mt-4 max-w-[28ch] text-[14px] font-medium leading-relaxed text-[var(--k-muted)]">
                Task-linked time tracking for freelancers. The log matches the work, then leaves as a draft.
              </p>
            </div>
            <StartLink className="w-fit" />
          </div>

          <div className="grid grid-cols-2 gap-8 lg:col-span-8 lg:grid-cols-4">
            {columns.map(([heading, links]) => (
              <div key={heading}>
                <h2 className="mb-4 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--k-muted)]">{heading}</h2>
                {links.map(([label, href]) => (
                  <Link key={label} href={href} className="block w-fit py-1.5 text-[13px] font-medium text-[var(--k-faint)] transition-colors duration-fast ease-out-soft hover:text-[var(--k-ink)]">
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-[var(--k-hairline)] pt-8 sm:flex-row">
          <p className="text-[13px] font-medium text-[var(--k-faint)]">© 2026 Kettles. Made for focused work.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] font-medium text-[var(--k-faint)]">
            <Link href="/legal/privacy" className="transition-colors duration-fast hover:text-[var(--k-ink)]">Privacy Policy</Link>
            <span aria-hidden className="opacity-30">·</span>
            <Link href="/legal/terms" className="transition-colors duration-fast hover:text-[var(--k-ink)]">Terms of Service</Link>
            <span aria-hidden className="opacity-30">·</span>
            <Link href="/pricing" className="transition-colors duration-fast hover:text-[var(--k-ink)]">Pricing</Link>
          </div>
        </div>
      </div>

      <div id="k-textured-footer" className="relative h-[280px] w-full overflow-hidden sm:h-[360px]">
        <div className="k-tf-glow pointer-events-none absolute -bottom-[40%] left-1/2 h-[80%] w-full max-w-[1200px] -translate-x-1/2 rounded-[100%] bg-[var(--k-accent)] opacity-30 blur-[100px]" />
        <p className="k-studio-mark pointer-events-none absolute inset-x-0 bottom-0 text-center text-[clamp(72px,18vw,280px)] font-black leading-[0.8] tracking-[-0.05em]">
          KETTLES
        </p>
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[var(--k-bg)] to-transparent" />
      </div>
    </footer>
  );
}

export function MarketingFrame({ children }: { children: React.ReactNode }) {
  return (
    <BeamsBackground className="kettles min-h-[100dvh] bg-transparent" intensity="strong">
      <MarketingNav />
      {children}
      <MarketingFooter />
    </BeamsBackground>
  );
}
