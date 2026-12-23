"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FEATURE_PATHS } from "@/lib/marketing-offer";
import { Cat } from "@/components/lcd/parts";
import { Wordmark } from "@/components/marketing/pieces";
import { DISPLAY_SCRIPT, setDisplay, useDisplay } from "@/components/marketing/use-display";
import "./landing.css";

const NAV = [
  { label: "Features", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "Questions", href: "/#faq" },
] as const;

const FOOTER: readonly (readonly [string, readonly (readonly [string, string])[]])[] = [
  ["Product", [["Features", "/features"], ["Pricing", "/pricing"], ["Windows app", "/features#desktop"], ["Questions", "/#faq"]]],
  ["What it does", FEATURE_PATHS.map((path) => [path.label, `/features#${path.id}`] as const)],
  ["Account", [["Start free", "/auth"], ["Sign in", "/auth"], ["Your data", "/#security"]]],
  ["Legal", [["Privacy Policy", "/legal/privacy"], ["Terms of Service", "/legal/terms"]]],
];

function DisplaySwitch() {
  const display = useDisplay();
  return (
    <div className="k-switch" role="group" aria-label="Display">
      <button type="button" aria-pressed={display === "day"} onClick={() => setDisplay("day")}>
        Day
      </button>
      <button type="button" aria-pressed={display === "night"} onClick={() => setDisplay("night")}>
        Night
      </button>
    </div>
  );
}

function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!sentinel.current) return;
    const io = new IntersectionObserver(([entry]) => setSolid(!entry.isIntersecting));
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div ref={sentinel} aria-hidden className="absolute top-0 h-2 w-px" />
      <header className="k-nav" data-solid={solid ? "" : undefined} data-open={open ? "" : undefined}>
        <div className="k-wrap k-nav-row">
          <Link href="/" aria-label="Kettles home">
            <Wordmark className="block h-6 w-auto" />
          </Link>
          <nav className="k-nav-links" aria-label="Main">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="k-nav-side">
            <DisplaySwitch />
            <Link href="/auth">Sign in</Link>
            <Link href="/auth" className="k-btn" data-size="sm">
              Start free
            </Link>
          </div>
          <button
            type="button"
            className="k-btn k-menu-btn"
            data-size="sm"
            aria-expanded={open}
            aria-controls="k-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
        <nav id="k-menu" className="k-wrap k-menu" aria-label="Menu">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
          <Link href="/auth">Sign in</Link>
          <Link href="/auth" className="k-btn">
            Start free
          </Link>
          <DisplaySwitch />
        </nav>
      </header>
    </>
  );
}

function Footer() {
  return (
    <footer className="k-foot">
      <div className="k-wrap">
        <Cat state="drowsy" scale={0.5} beat={900} />
        <div className="k-foot-row">
          <div>
            <Wordmark className="block h-7 w-auto" />
            <p className="k-small mt-4 max-w-[30ch]">
              Time tracking for freelancers. The time stays on the task, then leaves as a draft you can send.
            </p>
          </div>
          <div className="k-foot-cols">
            {FOOTER.map(([heading, links]) => (
              <div key={heading}>
                <h2>{heading}</h2>
                {links.map(([label, href]) => (
                  <Link key={label} href={href}>
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
        <p className="k-small pb-10">© {new Date().getFullYear()} Kettles</p>
      </div>
    </footer>
  );
}

export function MarketingFrame({ children }: { children: React.ReactNode }) {
  const display = useDisplay();
  return (
    <div className="kettles" data-display={display} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: DISPLAY_SCRIPT }} />
      <Nav />
      {children}
      <Footer />
    </div>
  );
}
