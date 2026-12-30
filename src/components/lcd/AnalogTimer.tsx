"use client";

import { useRef, type ReactNode } from "react";
import { formatHMS, formatMinSec, formatMSS, formatWallTime } from "@/lib/format";
import { kettleHeat } from "@/lib/kettle-heat";
import { litBlocks } from "@/lib/lcd";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import type { Session } from "@/lib/types";
import { useNight, useStill } from "@/lib/use-analog";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { KettleDisplay } from "./KettleDisplay";
import { Blocks, Digits } from "./parts";

type ClockProps = { session: Session; plannedSeconds: number; paused: boolean; finishing?: boolean };

/**
 * The running timer in Analog: the kettle stands on the hob and heats with the
 * plan. The page passes its own header and controls, so both displays start,
 * pause and finish a session the same way.
 */
export function AnalogTimer({
  finishing,
  longTitle,
  header,
  controls,
  ...clock
}: ClockProps & { finishing: boolean; longTitle: boolean; header: ReactNode; controls: ReactNode }) {
  return (
    <section
      aria-label="Current session"
      data-long={longTitle ? "" : undefined}
      className={cn("lcd-stage lcd-timer", finishing && "opacity-45")}
    >
      <TimerKettle {...clock}>{header}</TimerKettle>
      <div className="lcd-hob">
        <HobClock {...clock} finishing={finishing} />
        {controls}
      </div>
    </section>
  );
}

function TimerKettle({ session, plannedSeconds, paused, children }: ClockProps & { children: ReactNode }) {
  const night = useNight();
  const still = useStill();
  const copy = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  // Heat moves over minutes. The clock below has its own tick.
  const now = useNow(5000, session.state === "running");
  const heat = kettleHeat({ elapsed: elapsedSecondsFor(session, now), planned: plannedSeconds, paused });
  return (
    <div className="lcd-view">
      <KettleDisplay heat={heat} night={night} anchorRef={anchor} copyRef={copy} allDay still={still} />
      <div ref={copy} className="self-start">{children}</div>
      <div ref={anchor} className="lcd-anchor" />
    </div>
  );
}

/** The one part of the page that re-renders every second. */
function HobClock({ session, plannedSeconds, paused, finishing }: ClockProps) {
  const now = useNow(1000, session.state === "running");
  const elapsed = elapsedSecondsFor(session, now);
  const planned = plannedSeconds > 0;
  const over = planned && elapsed > plannedSeconds;
  const shown = !planned ? elapsed : Math.abs(plannedSeconds - elapsed);
  // Without a plan the ruler counts the minutes of the current hour.
  const lit = planned ? litBlocks(elapsed / plannedSeconds, 60) : Math.floor(elapsed / 60) % 60;

  return (
    <div className="lcd-clock">
      <p className="lcd-clock-note">
        <strong data-flag={over || paused || finishing ? "" : undefined}>
          {finishing ? "Review" : paused ? "Paused" : over ? "Over" : planned ? "Left" : "No limit"}
        </strong>
        <span className="tabular-nums">
          {planned ? `${formatMinSec(elapsed)} ${over ? "total" : "worked"}` : `Since ${formatWallTime(session.startedAt)}`}
          {planned && !over && !paused && !finishing && `, ends ${formatWallTime(now + (plannedSeconds - elapsed) * 1000)}`}
        </span>
      </p>
      <Blocks lit={lit} total={60} className="lcd-ruler" />
      <span role="timer">
        <Digits value={formatHMS(shown)} />
      </span>
    </div>
  );
}

/** The setup panel's clock. Starting a session puts this kettle on the heat. */
export function AnalogSetup({ minutes }: { minutes: number }) {
  const night = useNight();
  const still = useStill();
  const copy = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <div className="lcd-stage lcd-setup">
      <div className="lcd-view">
        <KettleDisplay heat={0} night={night} anchorRef={anchor} copyRef={copy} allDay still={still} />
        <div ref={anchor} className="lcd-anchor" />
      </div>
      <div className="lcd-hob">
        <Digits value={formatMSS(minutes * 60)} />
        <p>{minutes > 0 ? "Counts down" : "Counts up, no limit"}</p>
      </div>
    </div>
  );
}
