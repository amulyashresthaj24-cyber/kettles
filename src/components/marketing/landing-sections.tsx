"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatCurrency, formatDuration } from "@/lib/format";
import { earningsCents } from "@/lib/rates";
import { visitDraftText } from "@/lib/visit-draft";
import { useNow } from "@/lib/use-now";
import { INCLUDED_NOW } from "@/lib/marketing-offer";
import { DesktopScene, DraftScreen, ReceiptScreen, TasksScreen, TimerScreen } from "@/components/marketing/screens";
import { VisitClock } from "@/components/marketing/landing-hero";
import { useVisit } from "@/components/marketing/visit-session";

const WINDOWS_DOWNLOAD = "https://github.com/amulyashresthaj24-cyber/kettles/releases/latest";

// --- What forgetting costs ---------------------------------------------------

const WORK_DAYS = 260;
const DAY_MINUTES = 8 * 60;

export function Cost() {
  const { visit, setRate, note } = useVisit();
  const [minutes, setMinutes] = useState(20);
  const lostMinutes = minutes * WORK_DAYS;
  const lostDays = lostMinutes / DAY_MINUTES;
  const whole = Math.floor(lostDays);
  const partial = lostDays - whole > 0.05;
  const money = formatCurrency(earningsCents(lostMinutes * 60, visit.rate)).replace(/\.00$/, "");
  const firstLost = WORK_DAYS - whole - (partial ? 1 : 0);

  return (
    <section className="k-section" id="cost">
      <div className="k-wrap">
        <h2 className="k-h2 max-w-[21em]">
          Forget {minutes} minutes a day and you work {Math.round(lostDays)} days a year for free.
        </h2>
        <div className="k-split mt-14">
          <div className="grid content-start gap-9">
            <label className="k-range">
              <span>
                Minutes you forget to log
                <output className="k-num">{minutes}</output>
              </span>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={minutes}
                style={{ "--at": `${((minutes - 5) / 55) * 100}%` } as React.CSSProperties}
                onChange={(event) => setMinutes(Number(event.target.value))}
              />
            </label>
            <label className="k-range">
              <span>
                What you charge an hour
                <output className="k-num">${visit.rate}</output>
              </span>
              <input
                type="range"
                min={20}
                max={200}
                step={5}
                value={visit.rate}
                style={{ "--at": `${((visit.rate - 20) / 180) * 100}%` } as React.CSSProperties}
                onChange={(event) => setRate(Number(event.target.value))}
                onPointerUp={() => note("Worked out what forgetting costs")}
                onKeyUp={() => note("Worked out what forgetting costs")}
              />
            </label>
            <p className="k-text mt-2">
              That&apos;s <strong className="k-num text-[20px]">{money}</strong> of finished work that never reaches an
              invoice. It usually goes a few minutes at a time: the quick reply, the fix before lunch, the timer you
              meant to start.
            </p>
          </div>
          <figure>
            <div className="k-year" aria-hidden>
              {Array.from({ length: WORK_DAYS }, (_, i) => (
                <i key={i} data-lost={i < firstLost ? undefined : partial && i === firstLost ? "part" : ""} />
              ))}
            </div>
            <figcaption className="k-small mt-5">
              Each square is one working day, 260 in a year at eight hours each. The filled ones are unpaid.
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

// --- How it works ------------------------------------------------------------

const STEPS = [
  {
    title: "Pick the task first",
    body: "The timer starts on a task, and the task already knows its client and its rate. There's no blank stopwatch to label on Friday.",
    Screen: TasksScreen,
  },
  {
    title: "Let it run",
    body: "Close the tab, restart, switch to your laptop. The running session is saved, so the clock is right wherever you open it.",
    Screen: TimerScreen,
  },
  {
    title: "Stop, and it's written down",
    body: "You get a short receipt: how long, on what, at which rate. Add a line about what you did if you want the client to see it.",
    Screen: ReceiptScreen,
  },
  {
    title: "Paste it into an email",
    body: "Unbilled hours turn into a plain-text draft for each client. Copy it, send it, mark it billed. The next draft only has new hours.",
    Screen: DraftScreen,
  },
] as const;

export function How() {
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  const Active = STEPS[active].Screen;

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(steps.current.indexOf(entry.target as HTMLDivElement));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    for (const step of steps.current) if (step) io.observe(step);
    return () => io.disconnect();
  }, []);

  return (
    <section id="how">
      <div className="k-wrap">
        <h2 className="k-h2 max-w-[16em]">From a task to an invoice, without a timesheet in between.</h2>
        <div className="k-how mt-10 lg:mt-0">
          <div>
            {STEPS.map(({ title, body, Screen }, i) => (
              <div
                key={title}
                ref={(el) => {
                  steps.current[i] = el;
                }}
                className="k-step"
                data-on={active === i ? "" : undefined}
              >
                <h3 className="k-h3">{title}</h3>
                <p className="k-text max-w-[42ch]">{body}</p>
                <div className="k-step-screen">
                  <Screen />
                </div>
              </div>
            ))}
          </div>
          <div className="k-device-col" aria-hidden>
            <div className="k-device">
              <div key={active} className="k-wipe">
                <Active />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// --- Idle time ---------------------------------------------------------------

const BEFORE = 55;
const GAP = 46;
const AFTER = 69;
const time = (minutes: number) => formatDuration(minutes * 60);

/** Labels, hints and outcomes follow IdleRecoveryCard and lib/idle-recovery. */
const ANSWERS = [
  { label: "Trim idle", hint: "Idle time is not billed", minutes: BEFORE + AFTER, gap: "", says: `Trimmed ${time(GAP)}. Back at ${time(BEFORE + AFTER)}.` },
  { label: "Count as work", hint: "You were working away from the keyboard", minutes: BEFORE + GAP + AFTER, gap: "k-solid", says: `Counted ${time(GAP)} as work. Now at ${time(BEFORE + GAP + AFTER)}.` },
  { label: "Save as draft", hint: "Log the gap separately to classify later", minutes: BEFORE + AFTER, gap: "k-hatch", says: `Saved ${time(GAP)} as a draft to classify. Back at ${time(BEFORE + AFTER)}.` },
  { label: "Finish there", hint: "End the session at 2:05 PM", minutes: BEFORE, gap: "", says: `Finished at 2:05 PM. ${time(BEFORE)} logged.` },
] as const;

export function Idle() {
  const { visit, note } = useVisit();
  const [choice, setChoice] = useState(0);
  const answer = ANSWERS[choice];
  const finished = answer.label === "Finish there";

  return (
    <section className="k-section" id="idle">
      <div className="k-wrap k-split" data-flip="">
        <div className="order-2 lg:order-1">
          <div className="k-strip" aria-hidden>
            <span className="k-solid" style={{ flexGrow: BEFORE }} />
            <span style={{ flexGrow: GAP }}>
              <span className={`absolute inset-0 ${answer.gap}`} />
            </span>
            <span className="k-solid" style={{ flexGrow: AFTER }} data-gone={finished ? "" : undefined} />
          </div>
          <div className="k-small mt-2 flex" aria-hidden>
            <span style={{ flexGrow: BEFORE, flexBasis: 0 }}>1:10 PM</span>
            <span style={{ flexGrow: GAP, flexBasis: 0 }}>2:05 PM</span>
            <span className="flex justify-between" style={{ flexGrow: AFTER, flexBasis: 0 }}>
              <span>2:51 PM</span>
              <span className="hidden sm:inline">4:00 PM</span>
            </span>
          </div>
          <div className="k-answers mt-7" role="group" aria-label="What was the gap?">
            {ANSWERS.map((item, i) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={choice === i}
                onClick={() => {
                  setChoice(i);
                  note(`Decided what to do with a ${GAP}-minute gap`);
                }}
              >
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </button>
            ))}
          </div>
          <p className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1" aria-live="polite">
            <span>{answer.says}</span>
            <span className="k-num text-[20px] font-semibold">
              {formatCurrency(earningsCents(answer.minutes * 60, visit.rate))}
            </span>
          </p>
        </div>
        <div className="order-1 grid content-start gap-5 lg:order-2">
          <h2 className="k-h2">You left for 46 minutes. It asks what that was.</h2>
          <p className="k-text">
            When you go quiet, the Windows app pauses and waits for you. Lunch or a client call, only you know. Pick an
            answer and see what it does to the bill.
          </p>
          <p className="k-text">
            Working with a coding agent? Connect Claude Code, Codex or Cursor, and stepping away while it works
            doesn&apos;t pause the clock.
          </p>
        </div>
      </div>
    </section>
  );
}

// --- Desktop -----------------------------------------------------------------

export function Desktop() {
  const { visit } = useVisit();
  const open = visit.status === "running" || visit.status === "paused";
  return (
    <section className="k-section k-inverse" id="desktop">
      <div className="k-wrap k-split items-center">
        <div className="grid gap-6">
          <h2 className="k-h2">It sits on top of the work you&apos;re billing.</h2>
          <p className="k-text">
            The Windows app keeps the clock in view while you&apos;re in another file. Hide the main window and only the
            companion stays. This one is the cat. There are others, or you can bring your own.
          </p>
          <dl className="grid max-w-[420px] gap-3">
            <div className="flex items-baseline justify-between gap-4 border-b-2 border-[color:var(--ink-rule)] pb-3">
              <dt>Start or pause the timer</dt>
              <dd className="k-num whitespace-nowrap text-[15px]">Alt Shift Space</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-b-2 border-[color:var(--ink-rule)] pb-3">
              <dt>Hide or show the window</dt>
              <dd className="k-num whitespace-nowrap text-[15px]">Alt Shift T</dd>
            </div>
          </dl>
          <div className="grid justify-items-start gap-3">
            <a href={WINDOWS_DOWNLOAD} className="k-btn" rel="noreferrer">
              Download for Windows
            </a>
            <p className="k-small max-w-[44ch]">
              Windows may warn you the first time. Choose More info, then Run anyway. On other systems, use the web app.
            </p>
          </div>
        </div>
        {/* With a session open, the overlay in the picture is the visitor's own. */}
        <DesktopScene task={open ? visit.task : undefined} clock={open ? <VisitClock /> : undefined} />
      </div>
    </section>
  );
}

// --- Account data (the Google sign-in review reads this section) ---------------

const DATA_USE = [
  {
    term: "Sign-in only",
    desc: "If you sign in with Google, Kettles requests your basic Google profile, name and email, only to create or open your account and keep your workspace secure. We do not read Gmail, Drive, Calendar, Contacts, or other Google services.",
  },
  {
    term: "What we store",
    desc: "Account identity plus the work data you create: clients, projects, tasks, and time sessions. That data powers timers, reports, and billing. We do not sell your personal information or use it for third-party advertising.",
  },
  {
    term: "What we don't",
    desc: "No screenshots. No keystroke logging. No productivity scores. Kettles records the time you start, and you own that record. The Windows app can also list the apps and sites open during a session. That's off until you turn it on, and the list stays on your PC.",
  },
] as const;

export function DataUse() {
  return (
    <section className="k-section" id="security">
      <div className="k-wrap k-split">
        <div className="grid content-start gap-5">
          <h2 className="k-h2">Why Kettles asks for your account data</h2>
          <p className="k-text">
            The details are in the{" "}
            <Link href="/legal/privacy" className="k-link">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/legal/terms" className="k-link">
              Terms of Service
            </Link>
            . You can read both without an account.
          </p>
        </div>
        <dl className="k-defs">
          {DATA_USE.map(({ term, desc }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd className="k-text">{desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

// --- Price -------------------------------------------------------

export function Price() {
  return (
    <section id="pricing" className="pb-[var(--section)]">
      <div className="k-wrap">
        <div className="k-box p-7 sm:p-12">
          <div className="k-split">
            <div className="grid content-start justify-items-start gap-6">
              <p className="k-fig text-[157.9px] leading-[0.8]">$0</p>
              <h2 className="k-h3 max-w-[18em]">Free while it&apos;s in beta. No card, no trial clock, no client limit.</h2>
              <div className="k-cta">
                <Link href="/auth" className="k-btn">
                  Start free
                </Link>
                <Link href="/pricing" className="k-link font-semibold">
                  About the price
                </Link>
              </div>
            </div>
            <ul className="k-list" data-cols="">
              {INCLUDED_NOW.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// --- The visit, as a draft -------------------------------------------------------

function LiveDraft() {
  const { visit } = useVisit();
  const now = useNow(1000, visit.status === "running");
  const text = visitDraftText(visit, now);
  return <pre className="k-pre">{text ?? "Starting the clock."}</pre>;
}

export function VisitDraft() {
  const { visit, start, stop } = useVisit();
  const now = useNow(1000, false);
  const [copied, setCopied] = useState(false);
  const idle = visit.status === "idle";
  const running = visit.status === "running";

  const copy = async () => {
    const text = visitDraftText(visit, running ? Date.now() : now);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the draft is on screen and can be selected by hand.
    }
  };

  return (
    <section id="draft">
      <div className="k-wrap k-split items-center">
        <div className="grid justify-items-start gap-6">
          <h2 className="k-h2">
            {idle ? "You never pressed start, so there's nothing here." : "Here's what this visit comes to."}
          </h2>
          <p className="k-lede">
            {idle
              ? "Kettles only counts time you tell it to. Start the clock and this page writes itself up."
              : "The app wrote this the way it writes a client's. Amounts are worked out to the second. Yours can start today."}
          </p>
          <div className="k-cta">
            <Link href="/auth" className="k-btn">
              Start free
            </Link>
            {idle && (
              <button type="button" className="k-btn" data-quiet="" onClick={start}>
                Start the clock
              </button>
            )}
            {running && (
              <button type="button" className="k-btn" data-quiet="" onClick={stop}>
                Stop the clock
              </button>
            )}
          </div>
        </div>
        <div className="k-box k-paper">
          {idle ? (
            <pre className="k-pre text-[color:var(--ink-faint)]">{"INVOICE DRAFT\n\nNo time recorded."}</pre>
          ) : (
            <>
              <div className="k-print">
                <LiveDraft />
              </div>
              <button type="button" className="k-btn mt-6" data-size="sm" onClick={copy}>
                {copied ? "Copied" : "Copy draft"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
