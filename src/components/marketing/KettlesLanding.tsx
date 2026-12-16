"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeroVisuals } from "@/components/marketing/MockComponents";
import { WorkflowPreview } from "@/components/marketing/ProductSections";
import { LandingPet } from "@/components/marketing/LandingPet";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { PetShowcase } from "@/components/marketing/PetShowcase";
import { SteamMotif } from "@/components/marketing/art";
import { LANDING_FAQS } from "@/lib/landing-faq";
import { FEATURE_PATHS } from "@/lib/marketing-offer";
import DisplayCards from "@/components/ui/display-cards";
import {
  ArrowRight,
  ArrowsClockwise,
  Check,
  Coins,
  EyeSlash,
  Fire,
  Lock,
  LockKey,
  Plus,
  SealCheck,
  ShieldCheck,
  User,
  WarningOctagon,
  X,
} from "@/components/marketing/icons";

/* ============================================================================
   Kettles landing — full Tailwind rebuild from the Claude Design handoff.
   Dark, flat, single electric-blue accent (brand-locked). Asymmetric layouts,
   bento with perpetual CSS micro-loops, scroll choreography via one mount
   effect (CSS + tiny JS only, no animation library). Tokens live in landing.css
   under .kettles so the app theme is untouched.
   ========================================================================== */

// ----- kettle mascot -------------------------------------------------------
function Kettle({
  size = 96,
  tone = "steam",
  steam = true,
  lost = false,
}: {
  size?: number;
  tone?: "steam" | "accent";
  steam?: boolean;
  lost?: boolean;
}) {
  const body = tone === "accent" ? "var(--k-accent)" : "var(--k-steam)";
  const spout = tone === "accent" ? "var(--k-spout)" : "var(--k-accent2)";
  return (
    <div className={`relative inline-flex flex-col items-center ${lost ? "k-lost grayscale-[.55] brightness-90" : ""}`}>
      {lost && (
        <span className="k-qmark absolute -right-1.5 -top-1.5 text-[26px] font-bold text-[var(--k-accent2)]">?</span>
      )}
      {steam && !lost && (
        <svg className="k-steam -mb-1.5" width={size * 0.42} height={size * 0.38} viewBox="0 0 44 40" fill="none" aria-hidden>
          <path className="s1" d="M13 38 C9 29 18 24 13 15 C10 8 13 3 13 3" stroke="var(--k-steam)" strokeWidth="2.6" strokeLinecap="round" />
          <path className="s2" d="M24 38 C29 29 20 24 24 15 C28 8 24 3 24 3" stroke="var(--k-steam)" strokeWidth="2.6" strokeLinecap="round" />
          <path className="s3" d="M34 38 C30 30 38 24 34 16 C31 9 34 4 34 4" stroke="var(--k-steam)" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )}
      <svg className="k-pot" width={size} height={size} viewBox="22 17 85 86" fill="none" aria-hidden>
        <rect fill={body} x="40.28" y="8.04" width="20.92" height="48.34" transform="translate(82.95 -18.53) rotate(90)" />
        <rect fill={body} x="40.28" y="49.87" width="20.92" height="48.34" transform="translate(124.78 23.31) rotate(90)" />
        <rect fill={body} x="43.95" y="67.12" width="13.57" height="48.34" transform="translate(142.03 40.56) rotate(90)" />
        <polygon fill={spout} points="26.93 63.59 53.62 42.67 101.96 42.67 101.96 63.59 26.93 63.59" />
      </svg>
    </div>
  );
}

// ----- shared atoms --------------------------------------------------------
function PrimaryBtn({ href, children, magnet = false, big = false, solid = false, id }: { href: string; children: React.ReactNode; magnet?: boolean; big?: boolean; solid?: boolean; id?: string }) {
  if (solid) {
    return (
      <Link
        id={id}
        href={href}
        data-magnet={magnet ? "" : undefined}
        className={`k-press ${magnet ? "k-magnet" : ""} group inline-flex items-center justify-center gap-2 rounded-full bg-[var(--k-accent)] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(0,102,255,0.55)] hover:bg-[var(--k-accent-h)] whitespace-nowrap shrink-0 ${big ? "px-7 py-3.5 text-[16px]" : "px-5 py-2.5 text-[14px]"}`}
      >
        <span>{children}</span>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`transform transition-transform duration-200 group-hover:translate-x-1 shrink-0 ${big ? "h-[18px] w-[18px]" : "h-4 w-4"}`}>
          <path d="M13.75 8.125L17.5 11.875L13.75 15.625" />
          <path d="M2.5 4.375C2.5 6.36412 3.29018 8.27178 4.6967 9.6783C6.10322 11.0848 8.01088 11.875 10 11.875H17.5" />
        </svg>
      </Link>
    );
  }
  return (
    <Link
      id={id}
      href={href}
      data-magnet={magnet ? "" : undefined}
        className={`k-press ${magnet ? "k-magnet" : ""} group inline-flex items-center justify-center gap-1.5 font-semibold text-[var(--k-accent2)] hover:text-[var(--k-accent)] whitespace-nowrap shrink-0 ${big ? "text-[18px] py-1" : "text-[15px] py-1"}`}
    >
      <span>{children}</span>
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`transform transition-transform duration-200 group-hover:translate-x-1 shrink-0 ${big ? "h-5 w-5" : "h-4 w-4"}`}
      >
        <path d="M13.75 8.125L17.5 11.875L13.75 15.625" />
        <path d="M2.5 4.375C2.5 6.36412 3.29018 8.27178 4.6967 9.6783C6.10322 11.0848 8.01088 11.875 10 11.875H17.5" />
      </svg>
    </Link>
  );
}

// ----- email capture (interaction states) ----------------------------------
function EmailCapture() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "error" | "loading" | "done">("idle");
  const [msg, setMsg] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "loading") return;
    const trimmed = email.trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (!ok) {
      setState("error");
      setMsg("That email doesn't look right yet.");
      return;
    }
    setState("loading");
    setMsg("");
    // Hand the captured email to the real signup flow.
    router.push(`/auth?email=${encodeURIComponent(trimmed)}`);
    setState("done");
  }

  if (state === "done") {
    return (
      <div className="mx-auto flex max-w-[440px] items-center gap-3 rounded-2xl border border-[color:rgba(16,185,129,0.28)] bg-[color:rgba(16,185,129,0.1)] px-5 py-4 text-left">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--k-ok)] text-white">
          <Check size={18} weight="bold" />
        </span>
        <div>
          <p className="text-[14px] font-medium text-[var(--k-ink)]">Kettle&apos;s warming up.</p>
          <p className="text-[13px] text-[var(--k-muted)]">
            Continue in the app to{" "}
            <Link href={`/auth?email=${encodeURIComponent(email.trim())}`} className="text-[var(--k-accent2)] underline-offset-2 hover:underline">
              finish signing up
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-[460px] flex-col gap-2 text-left">
      <div className="flex flex-col gap-1.5 sm:flex-row">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="cta-email" className="sr-only">
            Work email
          </label>
          <input
            id="cta-email"
            type="email"
            inputMode="email"
            placeholder="you@studio.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (state === "error") setState("idle");
            }}
            aria-invalid={state === "error"}
            className={`h-12 w-full rounded-full border bg-[var(--k-card2)] px-4 text-[15px] text-[var(--k-ink)] outline-none transition placeholder:text-[var(--k-faint)] ${
              state === "error" ? "border-[var(--k-c3)]" : "border-[var(--k-line2)] focus:border-[var(--k-accent2)]"
            }`}
          />
        </div>
        <button
          type="submit"
          className="k-press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--k-accent)] px-6 text-[15px] font-medium text-white shadow-[0_14px_30px_-14px_rgba(0,102,255,0.55)] hover:bg-[var(--k-accent-h)] hover:-translate-y-0.5 transition-transform"
        >
          {state === "loading" ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <>
              Start free <ArrowRight size={16} weight="bold" />
            </>
          )}
        </button>
      </div>
      <p className={`min-h-[18px] px-1 text-[13px] ${state === "error" ? "text-[var(--k-c3)]" : "text-[var(--k-faint)]"}`}>
        {state === "error" ? msg : "Free to start · no card required."}
      </p>
    </form>
  );
}

// ===========================================================================
export function KettlesLanding() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(pointer:fine)").matches;
    const $ = <T extends Element = Element>(s: string) => root.querySelector(s) as T | null;
    const $$ = <T extends Element = Element>(s: string) => Array.from(root.querySelectorAll(s)) as T[];

    const cleanups: Array<() => void> = [];
    const on = (t: Window | Element, e: string, fn: EventListener, o?: AddEventListenerOptions) => {
      t.addEventListener(e, fn, o);
      cleanups.push(() => t.removeEventListener(e, fn, o));
    };
    const timers: number[] = [];
    const ivl = (fn: () => void, ms: number) => {
      const id = window.setInterval(fn, ms);
      timers.push(id);
      return id;
    };
    const observers: IntersectionObserver[] = [];

    // reveals
    $$(".k-stagger").forEach((g) =>
      Array.from(g.children).forEach((c, i) => (c as HTMLElement).style.setProperty("--i", String(i)))
    );
    const revs = $$(".k-reveal, .k-stagger");
    if (reduce) revs.forEach((e) => e.classList.add("k-in"));
    else {
      const ro = new IntersectionObserver(
        (ents) =>
          ents.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add("k-in");
              ro.unobserve(e.target);
            }
          }),
        { threshold: 0.01, rootMargin: "0px" }
      );
      observers.push(ro);
      revs.forEach((e) => ro.observe(e));
    }

    const once = (el: Element | null, cb: () => void, th = 0.4) => {
      if (!el) return;
      if (reduce) return cb();
      const o = new IntersectionObserver(
        (e) =>
          e.forEach((x) => {
            if (x.isIntersecting) {
              cb();
              o.unobserve(x.target);
            }
          }),
        { threshold: th }
      );
      observers.push(o);
      o.observe(el);
    };

    // count-ups
    const countUp = (node: HTMLElement) => {
      const t = parseFloat(node.dataset.count || "0");
      const dec = parseInt(node.dataset.decimals || "0", 10);
      if (reduce) return (node.textContent = t.toFixed(dec));
      const s = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - s) / 1300);
        node.textContent = (t * (1 - Math.pow(1 - p, 3))).toFixed(dec);
        if (p < 1) requestAnimationFrame(tick);
        else node.textContent = t.toFixed(dec);
      };
      requestAnimationFrame(tick);
    };
    $$<HTMLElement>("[data-count]").forEach((n) => once(n, () => countUp(n), 0.6));

    // hero live timer
    const heroTimer = $("#k-heroTimer");
    const heroMeter = $<HTMLElement>("#k-heroMeter");
    if (heroTimer) {
      let s = 848;
      const paint = () => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        heroTimer.textContent = `${m < 10 ? "0" : ""}${m}:${sec < 10 ? "0" : ""}${sec}`;
        if (heroMeter) heroMeter.style.width = Math.min(100, (s / 1500) * 100) + "%";
      };
      paint();
      if (!reduce) ivl(() => (s++, paint()), 1000);
    }

    // benefit countdown
    const bt = $("#k-benefitTimer");
    if (bt && !reduce)
      once(
        bt,
        () => {
          let s = 24 * 60;
          ivl(() => {
            s = s <= 0 ? 24 * 60 : s - 1;
            const m = Math.floor(s / 60);
            const sec = s % 60;
            bt.textContent = `${m < 10 ? "0" : ""}${m}:${sec < 10 ? "0" : ""}${sec}`;
          }, 1000);
        },
        0.5
      );

    // report bars + count
    once($("#k-report"), () => {
      $$<HTMLElement>("#k-report [data-w]").forEach((b) => requestAnimationFrame(() => (b.style.width = b.dataset.w || "")));
    }, 0.3);
    once($("#k-barset"), () => {
      $$<HTMLElement>("#k-barset [data-h]").forEach((b) => (b.style.height = b.dataset.h || ""));
    }, 0.4);

    // kanban auto-glide
    const kanban = $("#k-kanban");
    if (kanban && !reduce)
      once(
        kanban,
        () => {
          const card = kanban.querySelector("[data-card]");
          const cols = Array.from(kanban.querySelectorAll("[data-col]"));
          let i = 0;
          ivl(() => {
            i = (i + 1) % cols.length;
            if (!card) return;
            card.classList.add("ring-1", "ring-[var(--k-tint2)]", "scale-[1.03]");
            cols[i].appendChild(card);
            window.setTimeout(() => card.classList.remove("ring-1", "ring-[var(--k-tint2)]", "scale-[1.03]"), 480);
          }, 2200);
        },
        0.3
      );

    // workflow stepper
    const flow = $("#k-flow");
    const fill = $<HTMLElement>("#k-railFill");
    const steps = $$("[data-step]");
    if (flow) {
      if (reduce) {
        steps.forEach((s) => s.classList.add("k-step-on"));
        if (fill) fill.style.width = "100%";
      } else {
        let t = false;
        const upd = () => {
          const r = flow.getBoundingClientRect();
          let p = (innerHeight * 0.7 - r.top) / (r.height * 0.7);
          p = Math.max(0, Math.min(1, p));
          const active = Math.min(steps.length, Math.floor(p * steps.length + 0.15));
          steps.forEach((s, i) => s.classList.toggle("k-step-on", i < Math.max(1, active)));
          if (fill) fill.style.width = p * 100 + "%";
          t = false;
        };
        on(window, "scroll", () => {
          if (!t) {
            t = true;
            requestAnimationFrame(upd);
          }
        }, { passive: true });
        upd();
      }
    }


    // parallax benefit visuals
    if (!reduce) {
      const px = $$("[data-parallax]");
      let t = false;
      const fx = () => {
        px.forEach((el) => {
          const r = el.getBoundingClientRect();
          const off = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
          const inner = el.querySelector("[data-parallax-inner]") as HTMLElement | null;
          if (inner) inner.style.transform = `translateY(${off * -20}px)`;
        });
        t = false;
      };
      on(window, "scroll", () => {
        if (!t) {
          t = true;
          requestAnimationFrame(fx);
        }
      }, { passive: true });
      fx();
    }

    // magnetic buttons
    if (fine && !reduce) {
      $$<HTMLElement>("[data-magnet]").forEach((b) => {
        const move = (ev: Event) => {
          const e = ev as MouseEvent;
          const r = b.getBoundingClientRect();
          b.style.setProperty("--mx", String((e.clientX - (r.left + r.width / 2)) * 0.25));
          b.style.setProperty("--my", String((e.clientY - (r.top + r.height / 2)) * 0.3));
        };
        const leave = () => {
          b.style.setProperty("--mx", "0");
          b.style.setProperty("--my", "0");
        };
        on(b, "mousemove", move);
        on(b, "mouseleave", leave);
      });
    }

    // final steam intensify near CTA
    const finalSteam = $("#k-finalSteam");
    const finalCta = $("#k-finalCta");
    const finalSec = $("#download");
    if (finalSteam && finalCta && finalSec && fine && !reduce) {
      const paths = Array.from(finalSteam.querySelectorAll("path")) as SVGPathElement[];
      on(finalSec, "mousemove", ((ev: Event) => {
        const e = ev as MouseEvent;
        const r = finalCta.getBoundingClientRect();
        const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
        const k = Math.max(0, 1 - d / 360);
        paths.forEach((p) => (p.style.strokeWidth = 2.8 + k * 1.8 + "px"));
      }) as EventListener);
      on(finalSec, "mouseleave", () => paths.forEach((p) => (p.style.strokeWidth = "")));
    }

    return () => {
      cleanups.forEach((f) => f());
      timers.forEach((id) => clearInterval(id));
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  const faqs = LANDING_FAQS;

  return (
    <MarketingFrame>
      <div ref={rootRef}>
      <main id="top">
        {/* ===================== HERO (Centered layout + flanking visual cards) ===================== */}
        <section className="relative isolate z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1240px] flex-col items-center justify-between overflow-x-clip px-6 pb-0 pt-[clamp(104px,13vh,146px)] text-center">
          {/* Copy sits centred with the product cards banded underneath.
              Spacing beat inside the copy group stays uneven on purpose:
              headline and lede bind close, then a generous break to the CTA. */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
            <h1 className="k-reveal text-[clamp(38px,5.4vw,66px)] font-bold leading-[1.03] tracking-[-0.038em] text-balance max-w-[19ch]">
              Time tracking that does the remembering for you.
            </h1>
            <p className="k-reveal mt-5 max-w-[52ch] text-[clamp(16px,1.35vw,19px)] leading-[1.55] text-[var(--k-muted)] text-pretty">
              Task-linked time tracking for freelancers. Pick a task, hit start, and
              every minute locks to the work — ready to bill at the end of the week.
            </p>
            <div className="k-reveal mt-11 flex flex-col items-center gap-3.5">
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
                <PrimaryBtn href="/auth" big magnet solid>
                  Start free
                </PrimaryBtn>
                <Link
                  href="#how"
                  className="k-press inline-flex items-center gap-1.5 text-[15px] font-medium text-[var(--k-muted)] transition-colors hover:text-[var(--k-ink)]"
                >
                  See how it works
                  <ArrowRight size={16} weight="bold" />
                </Link>
              </div>
              <span className="text-[13px] text-[var(--k-faint)]">No card required · free to start</span>
            </div>
          </div>

          <div className="k-reveal relative z-10 mt-12 flex w-full flex-col items-center">
            <HeroVisuals />
            <div className="relative mt-6 flex h-28 items-end justify-center">
              <SteamMotif className="k-hero-steam pointer-events-none absolute bottom-16 h-24 w-auto" />
              <LandingPet scale={0.58} className="pointer-events-auto relative z-10" />
            </div>
          </div>
        </section>

        <nav aria-label="Product areas" className="relative z-20 border-y border-[var(--k-line)] bg-[var(--k-bg)]">
          <div className="mx-auto grid max-w-[1180px] grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_PATHS.map((path) => (
              <Link
                key={path.id}
                href={`/features#${path.id}`}
                className="group flex items-start gap-4 border-b border-[var(--k-line)] px-6 py-6 transition-colors duration-fast hover:bg-[var(--k-surface-soft)] last:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0"
              >
                <span className="k-mono pt-1 text-[12px] text-[var(--k-faint)]">{path.index}</span>
                <span>
                  <span className="block text-[16px] font-semibold text-[var(--k-ink)]">{path.label}</span>
                  <span className="mt-1 block text-[13px] text-[var(--k-muted)]">{path.line}</span>
                </span>
              </Link>
            ))}
          </div>
        </nav>

        {/* ===================== HOW IT WORKS (Bento Grid) ===================== */}
        <section id="how" className="relative z-20 k-section bg-[var(--k-bg)]">
          <div className="mx-auto max-w-[1180px] px-6">
            <div className="k-reveal mb-12 max-w-[46ch] text-left">
              <h2 className="k-h2">Three steps. One honest record.</h2>
              <p className="mt-4 k-lede">
                No stopwatch guesswork. Pick the task, let the kettle boil, and the time locks itself to the work.
              </p>
              <Link href="/features" className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--k-accent2)] hover:text-[var(--k-ink)]">
                Full feature tour <ArrowRight size={15} weight="bold" />
              </Link>
            </div>
            
            {/* Asymmetric bento: a wide opener, a narrow middle beat, and a
                full-width closer that reads horizontally. Collapses to a
                single column below md. */}
            <div className="k-reveal grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Card 1: Pick a task */}
              <div className="group relative md:col-span-7 rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1">
                <div className="absolute -top-24 -left-24 w-64 h-64 rounded-full bg-gradient-to-br from-[var(--k-wash-20)] via-[var(--k-wash-10)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative h-full flex flex-col justify-between bg-[var(--k-surface)]/60 rounded-[22px] p-6 backdrop-blur-md border border-[var(--k-hairline)] min-h-[320px]">
                  <div className="relative z-10 flex w-full flex-1 items-center justify-center py-2">
                    {/* Floating Cards Graphic */}
                    <div className="relative w-40 h-32">
                      <div className="absolute top-4 left-0 w-24 h-28 rounded-xl border border-white/10 bg-[image:var(--k-chip-grad)] transform -rotate-6 shadow-2xl transition-transform duration-500 group-hover:-rotate-12 group-hover:-translate-x-2 flex flex-col gap-2 p-3">
                        <div className="w-10 h-1 rounded-full bg-white/20" />
                        <div className="w-16 h-1 rounded-full bg-white/10" />
                        <div className="w-12 h-1 rounded-full bg-white/10" />
                      </div>
                      <div className="absolute top-0 left-8 w-28 h-32 rounded-xl border border-white/10 bg-[image:var(--k-chip-grad)] shadow-2xl transition-transform duration-500 group-hover:translate-x-2 group-hover:-translate-y-2 flex flex-col items-center p-3 relative overflow-hidden">
                        <div className="w-16 h-1.5 rounded-full bg-white/20 mb-2 mt-2 self-start" />
                        <div className="w-full flex-1 border border-white/10 rounded-lg mt-1 relative overflow-hidden flex items-end">
                           <svg viewBox="0 0 100 50" className="w-full h-full opacity-30 text-white" preserveAspectRatio="none">
                             <path d="M0,50 Q25,20 50,40 T100,10 L100,50 Z" fill="currentColor"/>
                           </svg>
                        </div>
                        {/* Glowing Planet */}
                        <div className="absolute -bottom-2 -right-2 w-16 h-16 rounded-full bg-gradient-to-tr from-[var(--k-accent)] to-[var(--k-accent2)] shadow-[0_0_30px_rgba(0,102,255,0.6)] flex flex-col items-center justify-center overflow-hidden">
                          {/* Stripes on planet */}
                          <div className="w-full h-1.5 bg-white/20 transform rotate-12 mb-1.5" />
                          <div className="w-full h-1 bg-white/20 transform rotate-12" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-6 flex flex-col gap-2 relative z-10">
                    <h3 className="k-h3">Pick a task</h3>
                    <p className="k-body pr-6">Choose what you&apos;re working on. The timer attaches to that task, not a blank stopwatch.</p>
                  </div>
                </div>
              </div>

              {/* Card 2: The kettle boils */}
              <div className="group relative md:col-span-5 rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1">
                <div className="absolute -top-24 -left-24 w-64 h-64 rounded-full bg-gradient-to-br from-[var(--k-wash-20)] via-[var(--k-wash-10)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative h-full flex flex-col justify-between bg-[var(--k-surface)]/60 rounded-[22px] p-6 backdrop-blur-md border border-[var(--k-hairline)] min-h-[320px]">
                  <div className="relative z-10 flex w-full flex-1 items-center justify-center py-2">
                    {/* Clock Graphic */}
                    <div className="relative w-28 h-28 rounded-full border border-white/10 bg-[image:var(--k-chip-grad)] shadow-2xl flex items-center justify-center transition-transform duration-500 group-hover:scale-105">
                      {/* Inner ring */}
                      <div className="absolute inset-2 rounded-full border border-white/5" />
                      
                      {/* Tick marks */}
                      <div className="absolute top-3 w-1 h-1.5 bg-white/20 rounded-full" />
                      <div className="absolute bottom-3 w-1 h-1.5 bg-white/20 rounded-full" />
                      <div className="absolute left-3 w-1.5 h-1 bg-white/20 rounded-full" />
                      <div className="absolute right-3 w-1.5 h-1 bg-white/20 rounded-full" />

                      {/* Hour hand */}
                      <div className="absolute inset-0 rotate-45 transition-transform duration-1000 ease-out group-hover:rotate-[405deg]">
                        <div className="absolute bottom-1/2 left-1/2 -translate-x-1/2 w-1.5 h-6 bg-white/30 rounded-full origin-bottom translate-y-[1px]" />
                      </div>

                      {/* Minute hand */}
                      <div className="absolute inset-0 transition-transform duration-[1500ms] ease-out group-hover:rotate-[1080deg]">
                        <div className="absolute bottom-1/2 left-1/2 -translate-x-1/2 w-1 h-10 bg-gradient-to-t from-[var(--k-accent)] to-[var(--k-accent2)] shadow-[0_0_12px_rgba(51,133,255,0.6)] rounded-full origin-bottom translate-y-[1px]" />
                      </div>

                      {/* Center dot */}
                      <div className="w-2.5 h-2.5 rounded-full bg-[var(--k-accent)] shadow-[0_0_10px_rgba(51,133,255,0.8)] z-10" />
                    </div>
                  </div>
                  <div className="mt-6 flex flex-col gap-2 relative z-10">
                    <h3 className="k-h3">The timer runs</h3>
                    <p className="k-body pr-6">Watch your focus session count down. Close the app, switch devices. Your progress keeps ticking in the cloud.</p>
                  </div>
                </div>
              </div>

              {/* Card 3: Time locks to the task */}
              <div className="group relative md:col-span-12 rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1">
                <div className="absolute -top-24 -left-24 w-64 h-64 rounded-full bg-gradient-to-br from-[var(--k-wash-20)] via-[var(--k-wash-10)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative h-full flex flex-col justify-between gap-6 bg-[var(--k-surface)]/60 rounded-[22px] p-6 backdrop-blur-md border border-[var(--k-hairline)] min-h-[220px] md:flex-row md:items-center md:gap-14 md:p-10">
                  <div className="relative flex h-40 w-full items-center justify-center md:h-auto md:w-[46%] md:shrink-0 md:py-4">
                    {/* Sleek Progress/Pill Graphic */}
                    <div className="relative flex h-20 w-full max-w-[400px] items-center rounded-full border border-white/10 bg-[image:var(--k-chip-grad)] px-4 shadow-2xl backdrop-blur-md transition-transform duration-500 group-hover:scale-105">
                      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-[var(--k-accent)] to-[var(--k-accent2)] flex items-center justify-center shadow-[0_0_15px_rgba(0,102,255,0.4)]">
                        <Check size={16} weight="bold" className="text-white drop-shadow-[0_0_4px_rgba(255,255,255,0.6)] absolute transition-all duration-300 group-hover:opacity-0 group-hover:scale-75" />
                        <Lock size={16} weight="bold" className="text-white drop-shadow-[0_0_4px_rgba(255,255,255,0.6)] absolute opacity-0 scale-75 transition-all duration-300 group-hover:opacity-100 group-hover:scale-100" />
                      </div>
                      <div className="ml-4 flex h-8 flex-1 items-center rounded-full border border-[color:var(--k-well-line)] bg-[var(--k-well)] px-1.5 shadow-inner">
                        <div className="h-5 w-2/3 rounded-full bg-gradient-to-r from-[var(--k-accent)] to-[var(--k-accent2)] shadow-[0_0_10px_rgba(51,133,255,0.4)] transition-all duration-500 ease-out group-hover:w-[92%]" />
                      </div>
                    </div>
                  </div>
                  <div className="relative z-10 flex flex-col gap-2 md:mt-0 md:max-w-[46ch]">
                    <h3 className="k-h3">Time locks to the task</h3>
                    <p className="k-body pr-6">When the brew is done, the minutes seal to the task. No guessing, no backfilling, no rounding up.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================== PROBLEM (editorial, all cards legible) ===================== */}
        <section className="mx-auto max-w-[1180px] px-6 k-section">
          <div className="grid w-full grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-16">
            <div className="k-reveal lg:col-span-5">
              <h2 className="k-h2">
                Your logged hours don&apos;t match your real work.
              </h2>
              <p className="mt-5 k-lede">
                Guessed timesheets quietly cost you money and trust. Kettles fixes the leak at the source. No boxes, just an honest record.
              </p>
            </div>

            <div className="k-reveal flex min-h-[22rem] items-center justify-center lg:col-span-7 lg:justify-end lg:pr-2">
              <DisplayCards
                cards={[
                  {
                    icon: <Coins size={20} weight="bold" />,
                    title: "Underbilling",
                    description: "Forgotten minutes are unpaid minutes.",
                    accent: "var(--k-c3)",
                  },
                  {
                    icon: <WarningOctagon size={20} weight="bold" />,
                    title: "The distraction tax",
                    description: "A guessed timesheet is a story, not a record.",
                    accent: "var(--k-accent2)",
                  },
                  {
                    icon: <X size={20} weight="bold" />,
                    title: "Broken self-trust",
                    description: "A log you don't trust is one you stop opening.",
                    accent: "var(--k-accent2)",
                  },
                ]}
              />
            </div>
          </div>
        </section>

        {/* ===================== FEATURES (4-levels Analytics Style) ===================== */}
        <section id="features" className="k-texture relative overflow-hidden border-y border-[var(--k-line)] bg-[var(--k-bg)] k-section">
          <div className="relative z-10">
            <WorkflowPreview />
          </div>
        </section>

        {/* ===================== COMPANION (asymmetric focal + states) ===================== */}
        <section className="relative z-10 border-y border-[var(--k-line)] bg-[var(--k-bg2)] k-section">
          <div className="mx-auto max-w-[1180px] px-6">
            <div className="k-reveal mx-auto max-w-[740px] text-center">
              <h2 className="k-h2">You&apos;re not focusing alone.</h2>
              <p className="mx-auto mt-5 k-lede">
                Your kettle stays warm while you work, whistles when a brew is done, and wanders off when you go cold. Keep your streak. Keep the kettle on.
              </p>
            </div>
            <div className="mt-14 grid grid-cols-1 gap-[18px] lg:grid-cols-12">
              {/* focal */}
              <article className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[var(--k-line)] bg-[var(--k-card)] p-10 lg:col-span-6 lg:row-span-2 lg:min-h-[420px]">
                <div className="flex flex-1 items-center justify-center py-6">
                  <Kettle size={140} />
                </div>
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-[var(--k-line2)] bg-[var(--k-bg2)] px-3 py-1.5 text-[12px] font-medium text-[var(--k-ink2)]">Brewing</span>
                  <h3 className="mt-3 k-h3">Steaming along</h3>
                  <p className="mt-1.5 max-w-[40ch] text-[15px] text-[var(--k-muted)]">While you focus, it stays warm and whistles the moment the brew is done.</p>
                </div>
              </article>

              <CompanionState tone="idle" pill="Idle" title="Taking a breather" desc="On a break, it cools down quietly. No alarms, no nagging." />
              <CompanionState tone="lost" pill="Lost" title="Gone cold" desc="Go quiet too long and it wanders off. Start a brew and it comes right back." />
            </div>
          </div>
        </section>

        {/* ===================== DESKTOP PET OVERLAY SHOWCASE ===================== */}
        <PetShowcase />

        {/* ===================== TRUST / ACCOUNT DATA (OAuth homepage requirement) ===================== */}
        <section id="security" className="relative z-10 border-y border-[var(--k-line)] bg-[var(--k-bg2)] k-strip">
          {/* Editorial split rather than a centred stack: the centred version
              produced a bad rag on the lede and paired two identical cards.
              The two facts are now a divided list — grouping by rule, not by
              box. Copy is unchanged (OAuth homepage requirement). */}
          <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-x-16 gap-y-10 px-6 lg:grid-cols-12">
            <div className="k-reveal lg:col-span-5">
              <h2 className="k-h2">Why Kettles asks for your account data</h2>
              <p className="mt-5 max-w-[42ch] text-[16px] leading-[1.6] text-[var(--k-muted)]">
                <span className="font-semibold text-[var(--k-ink)]">No screenshots. No keystroke spying. No productivity scores.</span>{" "}
                Just an accurate time record you own.
              </p>
              <p className="mt-6 max-w-[42ch] text-[14px] leading-relaxed text-[var(--k-muted)]">
                Full details are in our{" "}
                <Link href="/legal/privacy" className="font-semibold text-[var(--k-accent2)] underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>
                {" "}and{" "}
                <Link href="/legal/terms" className="font-semibold text-[var(--k-accent2)] underline-offset-2 hover:underline">
                  Terms of Service
                </Link>
                . Both are public — no login required.
              </p>
            </div>

            <div className="k-reveal lg:col-span-7">
              <dl className="divide-y divide-[var(--k-line)] border-y border-[var(--k-line)]">
                {[
                  {
                    Icon: User,
                    term: "Sign-in only",
                    desc: "If you sign in with Google, Kettles requests your basic Google profile — name and email — only to create or open your account and keep your workspace secure. We do not read Gmail, Drive, Calendar, Contacts, or other Google services.",
                  },
                  {
                    Icon: LockKey,
                    term: "What we store",
                    desc: "Account identity plus the work data you create: clients, projects, tasks, and time sessions. That data powers timers, reports, and billing. We do not sell your personal information or use it for third-party advertising.",
                  },
                ].map(({ Icon, term, desc }) => (
                  <div key={term} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 py-7">
                    <Icon size={18} weight="bold" className="mt-0.5 text-[var(--k-accent2)]" />
                    <dt className="text-[15px] font-semibold text-[var(--k-ink)]">{term}</dt>
                    <dd className="col-start-2 text-[14px] leading-[1.65] text-[var(--k-muted)]">{desc}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-7 flex flex-wrap gap-2.5">
                {[[EyeSlash, "No screenshots"], [LockKey, "Encrypted in transit"], [ShieldCheck, "You own your data"], [SealCheck, "No productivity scores"]].map(([Ic, t]) => {
                  const Icon = Ic as typeof SealCheck;
                  return (
                    <span key={t as string} className="inline-flex items-center gap-2 rounded-full border border-[var(--k-line2)] bg-[var(--k-card)] px-3.5 py-2 text-[13px] font-medium text-[var(--k-ink2)]">
                      <Icon size={16} className="text-[var(--k-accent2)]" /> {t as string}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ===================== TESTIMONIALS (Bento Grid) & PRICING ===================== */}
        <section id="reviews" className="relative overflow-hidden border-y border-[var(--k-line)] k-section">
          {/* no section bg — let the fixed beam backdrop show through (parallax) */}
          <div className="relative z-10 mx-auto max-w-[1180px] px-6 flex flex-col gap-6">
            <div className="k-reveal mx-auto max-w-[740px] text-center mb-10">
              <h2 className="k-h2">The record is the proof.</h2>
              <p className="mt-4 k-lede">
                Hours lock to the task. Reports export. A draft copies the unbilled amount into the email you were going to send.
              </p>
            </div>

            <div className="k-reveal grid grid-cols-1 md:grid-cols-12 gap-6 w-full items-stretch">
              {/* Left Card: Quote */}
              <div className="md:col-span-7 group relative rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1 min-h-[440px]">
                <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-gradient-to-br from-[var(--k-wash-10)] via-[var(--k-wash-05)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-gradient-to-tl from-[var(--k-wash-10)] via-[var(--k-wash-05)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                
                <div className="relative flex h-full flex-col justify-between bg-[var(--k-surface)]/60 rounded-[22px] border border-[var(--k-hairline)] p-8 backdrop-blur-md md:p-12">
                  <p className="k-mono text-[12px] uppercase tracking-[0.14em] text-[var(--k-accent2)]">No borrowed quotes</p>
                  <p className="my-8 text-[clamp(22px,2.4vw,32px)] font-semibold leading-snug tracking-tight text-[var(--k-ink)]">
                    A log you can open next to the task you actually did.
                  </p>
                  <Link href="/features" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-[var(--k-accent2)] hover:text-[var(--k-ink)]">
                    Read the feature tour <ArrowRight size={15} weight="bold" />
                  </Link>
                </div>
              </div>

              {/* Right column — honest product highlights (no unbacked ratings) */}
              <div className="md:col-span-5 flex flex-col gap-6 justify-between">
                <div className="group relative rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1 flex-1 min-h-[208px]">
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 rounded-full bg-gradient-to-br from-[var(--k-wash-20)] via-[var(--k-wash-10)] to-transparent blur-3xl opacity-50 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                  <div className="relative h-full flex flex-col items-center justify-center bg-[var(--k-surface)]/60 rounded-[22px] p-6 backdrop-blur-md border border-[var(--k-hairline)] overflow-hidden text-center gap-3">
                    <div className="relative flex items-center justify-center w-14 h-14 rounded-full border border-white/10 bg-[image:var(--k-chip-grad)] shadow-xl transition-transform duration-500 group-hover:scale-105 group-hover:-translate-y-1">
                      <Fire size={20} className="text-white" weight="fill" />
                    </div>
                    <div>
                      <h4 className="text-[14px] font-semibold text-[var(--k-ink)] tracking-tight">Task-linked by default</h4>
                      <p className="text-[12px] text-[var(--k-muted)] mt-1.5 leading-relaxed max-w-[200px]">
                        Every brew attaches to a task. Copy a client invoice draft when the hours are ready to send.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="group relative rounded-3xl border border-[var(--k-hairline)] bg-[var(--k-surface-soft)] overflow-hidden hover:border-[var(--k-hairline2)] transition-colors p-1 flex-1 min-h-[208px]">
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 rounded-full bg-gradient-to-br from-[var(--k-wash-10)] via-[var(--k-wash-05)] to-transparent blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                  <div className="relative h-full flex flex-col items-center justify-center bg-[var(--k-surface)]/60 rounded-[22px] p-6 backdrop-blur-md border border-[var(--k-hairline)] overflow-hidden text-center gap-4">
                    <div className="relative flex items-center justify-center w-14 h-14 rounded-full border border-white/10 bg-[image:var(--k-chip-grad)] shadow-xl transition-transform duration-500 group-hover:scale-105 group-hover:-translate-y-1">
                      <ArrowsClockwise size={20} className="text-white" weight="bold" />
                    </div>
                    <div>
                      <h4 className="text-[14px] font-semibold text-[var(--k-ink)] tracking-tight">Survives tab closes</h4>
                      <p className="text-[12px] text-[var(--k-muted)] mt-1.5 leading-relaxed max-w-[200px]">
                        Sessions sync to the cloud. Close the browser, switch devices — the brew keeps ticking.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Integrated Pricing Card (Same border/gradient styling to fit Bento visual theme) */}
            <div id="pricing" className="k-reveal mt-2 overflow-hidden rounded-3xl border border-[var(--k-hairline2)] bg-gradient-to-br from-[var(--k-card2)] to-[var(--k-card)] shadow-2xl transition-colors duration-base hover:border-[var(--k-line3)]">
              <div className="grid grid-cols-1 items-center gap-10 p-10 md:grid-cols-12 md:p-12">
                <div className="md:col-span-7">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--k-accent2)] mb-2 block">Pricing</span>
                  <h3 className="k-h2">Start free. Brew on.</h3>
                  <p className="mt-3.5 k-lede">
                    Track every client and the whole ritual at no cost while Kettles is in beta.
                  </p>
                  <div className="mt-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                    <PrimaryBtn href="/auth" big magnet>
                      Start free
                    </PrimaryBtn>
                    <Link href="/pricing" className="text-[14px] font-semibold text-[var(--k-accent2)] hover:text-[var(--k-ink)]">
                      Full pricing page
                    </Link>
                  </div>
                </div>
                <div className="md:col-span-5 md:border-l md:border-[var(--k-hairline2)] md:pl-12">
                  <div className="flex items-baseline gap-2">
                    <span className="k-mono text-[52px] font-semibold tracking-[-0.035em] text-[var(--k-ink)]">$0</span>
                    <span className="text-[14px] text-[var(--k-muted)]">in beta</span>
                  </div>
                  <p className="mt-1 text-[14px] text-[var(--k-muted)]">No client limits, no feature gates.</p>
                  <p className="mt-5 text-[12px] text-[var(--k-faint)]">No card required · no trial clock</p>
                </div>
              </div>
            </div>

          </div>
        </section>

        {/* ===================== FAQ ===================== */}
        <section id="faq" className="relative z-10 border-t border-[var(--k-line)] bg-[var(--k-bg2)] k-section">
          <div className="mx-auto max-w-[720px] px-6">
            <div className="k-reveal text-center">
              <h2 className="k-h2">
                Questions, answered.
              </h2>
              <p className="mx-auto mt-4 k-lede">
                Straight answers about task-linked time, sync, and privacy.
              </p>
            </div>
            <div className="k-reveal mt-12 flex flex-col gap-3">
              {faqs.map(([q, a], i) => {
                const open = faqOpen === i;
                return (
                  <div
                    key={q}
                    className="overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[var(--k-card)] transition-colors hover:border-[var(--k-line2)]"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setFaqOpen(open ? null : i)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--k-ink)]">{q}</span>
                      <span
                        className={`grid h-7 w-7 flex-none place-items-center rounded-full border border-[var(--k-line2)] text-[var(--k-muted)] transition-transform duration-200 ${open ? "rotate-45 bg-[var(--k-tint)] text-[var(--k-accent2)]" : ""}`}
                        aria-hidden
                      >
                        <Plus size={14} weight="bold" />
                      </span>
                    </button>
                    {open && (
                      <div className="border-t border-[var(--k-line)] px-5 pb-5 pt-3">
                        <p className="k-body">{a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ===================== FINAL CTA (Redesigned with mock modal + spotlight) ===================== */}
        <section id="download" className="border-t border-[var(--k-line)] bg-[var(--k-bg)] px-6 k-section text-center overflow-hidden">
          <div className="mx-auto max-w-[1180px] flex flex-col items-center relative z-10">
            
            <h2 className="k-reveal k-h2">
              The kettle&apos;s ready when you are.
            </h2>
            <p className="k-reveal mx-auto mt-4 k-lede">
              Drop your email and pick up in the app. Every minute from here brews into a record you can bill.
            </p>

            {/* Keep the email capture functional */}
            <div className="k-reveal mt-10 w-full max-w-[460px]">
              <EmailCapture />
            </div>



          </div>
        </section>
      </main>


      </div>
    </MarketingFrame>
  );
}

function CompanionState({ tone, pill, title, desc }: { tone: "idle" | "lost"; pill: string; title: string; desc: string }) {
  return (
    <article className="flex items-center gap-5 rounded-3xl border border-[var(--k-line)] bg-[var(--k-card)] p-7 lg:col-span-6">
      <div className="grid h-24 w-24 flex-none place-items-center">
        <Kettle size={84} steam={false} lost={tone === "lost"} />
      </div>
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--k-line2)] bg-[var(--k-bg2)] px-3 py-1.5 text-[12px] font-medium text-[var(--k-ink2)]">{pill}</span>
        <h3 className="mt-3 k-h3">{title}</h3>
        <p className="mt-1.5 max-w-[34ch] k-body">{desc}</p>
      </div>
    </article>
  );
}

export default KettlesLanding;

