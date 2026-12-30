"use client";

import { useMemo, useRef, type ReactNode } from "react";
import Link from "next/link";
import { BudgetAlerts } from "@/components/BudgetAlerts";
import { ProjectMark } from "@/components/ProjectMark";
import { Button } from "@/components/ui/button";
import { Pause, Play, Plus, Timer } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { ui } from "@/components/ui/system";
import { formatCurrency, formatDuration, formatHMS } from "@/lib/format";
import type { InvoiceLedger } from "@/lib/invoice";
import { kettleHeat } from "@/lib/kettle-heat";
import { litBlocks, weekDays } from "@/lib/lcd";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { useApp } from "@/lib/store-supabase";
import type { Project, Session } from "@/lib/types";
import { useNight, useStill } from "@/lib/use-analog";
import { useNow } from "@/lib/use-now";
import { DayStrip } from "./DayStrip";
import { KettleDisplay } from "./KettleDisplay";
import { Blocks, Digits } from "./parts";

export interface AnalogHomeProps {
  greeting: string;
  date: string;
  dayStart: number;
  weekStart: number;
  weeklyTargetHours: number;
  sessions: Session[];
  todaySeconds: number;
  todaySessionCount: number;
  draftCount: number;
  weekSeconds: number;
  weekEarningsCents: number;
  active: { session: Session; title: string; detail: string } | null;
  ledger: InvoiceLedger;
  projects: { project: Project; done: number; total: number }[];
  onNewTask: () => void;
  /** The day's task list, the same one the normal dashboard shows. */
  tasks: ReactNode;
  /** App and site usage, on the desktop. */
  usage?: ReactNode;
}

/** The dashboard in Analog: what is on the hob, the shape of the day, then the work. */
export function AnalogHome(props: AnalogHomeProps) {
  return (
    <div className="lcd-home">
      <section className="lcd-stage lcd-home-stage" aria-label="Today">
        <HomeKettle active={props.active?.session ?? null} warm={props.todaySeconds > 0}>
          <h1>{props.greeting}</h1>
          <p className="mt-2 text-[15px] text-text-secondary">{props.date}</p>
          <p className="lcd-figure">{props.todaySeconds > 0 ? formatDuration(props.todaySeconds) : "0m"}</p>
          <p className="text-[15px] text-text-secondary">
            {props.todaySessionCount === 0
              ? "logged today"
              : `logged today in ${props.todaySessionCount} session${props.todaySessionCount === 1 ? "" : "s"}`}
            {props.draftCount > 0 && (
              <>
                {". "}
                <Link href="/drafts" className="lcd-link">
                  {props.draftCount} draft{props.draftCount === 1 ? "" : "s"} to confirm
                </Link>
              </>
            )}
          </p>
        </HomeKettle>
        <div className="lcd-hob">
          <HobRow active={props.active} onNewTask={props.onNewTask} />
          <DayStrip sessions={props.sessions} dayStart={props.dayStart} />
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {props.tasks}
          {props.projects.length > 0 && <ProjectMeters projects={props.projects} />}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <BudgetAlerts />
          <Week {...props} />
          {props.ledger.totalSeconds > 0 && <InvoiceSlip ledger={props.ledger} />}
          {props.usage}
        </div>
      </div>
    </div>
  );
}

function HomeKettle({ active, warm, children }: { active: Session | null; warm: boolean; children: ReactNode }) {
  const night = useNight();
  const still = useStill();
  const copy = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const now = useNow(5000, active?.state === "running");
  const heat = kettleHeat(
    active && {
      elapsed: elapsedSecondsFor(active, now),
      planned: (active.estimateMinutes ?? 0) * 60,
      paused: active.state !== "running",
    },
    warm
  );
  return (
    <div className="lcd-view">
      <KettleDisplay heat={heat} night={night} anchorRef={anchor} copyRef={copy} allDay still={still} />
      <div ref={copy} className="lcd-home-copy">{children}</div>
      <div ref={anchor} className="lcd-anchor" />
    </div>
  );
}

/** What is running, or how to start. */
function HobRow({ active, onNewTask }: { active: AnalogHomeProps["active"]; onNewTask: () => void }) {
  const pause = useApp((s) => s.pauseSession);
  const resume = useApp((s) => s.resumeSession);
  const idlePending = useApp((s) => !!s.pendingIdleRecoverySessionId);
  const now = useNow(1000, active?.session.state === "running");

  if (!active) {
    return (
      <div className="lcd-hob-row">
        <p className="lcd-hob-title">Nothing on the boil</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onNewTask}>
            <Plus size={16} aria-hidden />
            New task
          </Button>
          <Button asChild>
            <Link href="/timer">
              <Timer size={16} aria-hidden />
              Start timer
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const paused = active.session.state === "paused";
  return (
    <div className="lcd-hob-row">
      <div className="min-w-0">
        <p className="lcd-hob-title truncate" title={active.title}>{active.title}</p>
        <p className="truncate text-[14px] text-text-muted">{active.session.state === "running" ? active.detail : active.session.state === "finishing" ? "Paused for review" : "Paused"}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Digits value={formatHMS(elapsedSecondsFor(active.session, now))} />
        <div className="flex gap-2">
          {active.session.state !== "finishing" && (
            <Button
              size="icon"
              variant="secondary"
              aria-label={paused ? (idlePending ? "Resolve idle time first" : "Resume session") : "Pause session"}
              disabled={paused && idlePending}
              onClick={() => (paused ? resume() : pause())}
            >
              {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
            </Button>
          )}
          <Button asChild>
            <Link href="/timer">Open timer</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

const DAY_NAMES = ["M", "T", "W", "T", "F", "S", "S"];
const WEEK_ROWS = 14;

/** The week as stacks of blocks, half an hour each until a day outgrows the panel. */
function Week({ sessions, weekStart, dayStart, weekSeconds, weekEarningsCents, weeklyTargetHours }: AnalogHomeProps) {
  const days = useMemo(() => weekDays(sessions, weekStart), [sessions, weekStart]);
  const longest = Math.max(...days.map((d) => d.billable + d.internal));
  const unit = Math.max(1800, Math.ceil(longest / WEEK_ROWS / 900) * 900);
  return (
    <Panel padding="lg" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={ui.title}>This week</h2>
        <p className="text-[13px] tabular-nums text-text-muted">{formatDuration(weekSeconds)} of {weeklyTargetHours}h</p>
      </div>
      <ol className="lcd-week">
        {days.map((day, i) => {
          const billable = litBlocks(day.billable / (unit * WEEK_ROWS), WEEK_ROWS);
          const all = Math.max(billable, litBlocks((day.billable + day.internal) / (unit * WEEK_ROWS), WEEK_ROWS));
          return (
            <li
              key={day.start}
              data-today={day.start === dayStart ? "" : undefined}
              title={`${formatDuration(day.billable + day.internal)}, ${formatDuration(day.billable)} billable`}
            >
              <span className="sr-only">
                {new Date(day.start).toLocaleDateString("en-US", { weekday: "long" })}: {formatDuration(day.billable + day.internal)}
              </span>
              <span aria-hidden className="lcd-week-bar">
                {Array.from({ length: WEEK_ROWS }, (_, row) => (
                  <i key={row} data-kind={row < billable ? "billable" : row < all ? "internal" : "off"} />
                ))}
              </span>
              <b aria-hidden>{DAY_NAMES[i]}</b>
            </li>
          );
        })}
      </ol>
      <div className="flex items-end justify-between gap-3">
        <p className="text-[13px] text-text-muted">Billable this week</p>
        <p className={ui.statValue}>{formatCurrency(weekEarningsCents)}</p>
      </div>
    </Panel>
  );
}

const SLIP_LINES = 4;

/** Unbilled time, printed the way it will be sent. */
function InvoiceSlip({ ledger }: { ledger: InvoiceLedger }) {
  const lines = ledger.drafts.slice(0, SLIP_LINES);
  const more = ledger.drafts.length - lines.length;
  return (
    <section className="lcd-slip" aria-label="To invoice">
      <h2 className={ui.title}>To invoice</h2>
      <dl>
        {lines.map((draft) => (
          <div key={draft.id}>
            <dt className="truncate">{draft.clientName}</dt>
            <dd className="tabular-nums">{formatCurrency(draft.totalEarningsCents)}</dd>
          </div>
        ))}
        {more > 0 && (
          <div>
            <dt>{more} more</dt>
            <dd />
          </div>
        )}
      </dl>
      <p className="lcd-slip-total">{formatCurrency(ledger.totalEarningsCents)}</p>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-text-muted">{formatDuration(ledger.totalSeconds)} unbilled</p>
        <Button asChild size="sm">
          <Link href="/invoices">Open drafts</Link>
        </Button>
      </div>
    </section>
  );
}

function ProjectMeters({ projects }: { projects: AnalogHomeProps["projects"] }) {
  return (
    <Panel padding="lg" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={ui.title}>Projects</h2>
        <Link href="/projects" className="lcd-link text-[13px]">See all</Link>
      </div>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {projects.map(({ project, done, total }) => (
          <li key={project.id}>
            <Link href={`/projects/view?id=${project.id}`} className="grid gap-2 focus-ring">
              <span className="flex items-center gap-2 text-[14px] font-medium">
                <ProjectMark project={project} size={16} />
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                <span className="text-[13px] tabular-nums text-text-muted">{done}/{total}</span>
              </span>
              <Blocks lit={litBlocks(total > 0 ? done / total : 0, 24)} total={24} />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
