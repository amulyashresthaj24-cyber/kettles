"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatHMS, formatMinSec } from "@/lib/format";
import { WARM } from "@/lib/kettle-heat";
import { Pause, Play } from "@/components/marketing/icons";
import { KettleDisplay } from "@/components/lcd/KettleDisplay";
import { Cat, Digits } from "@/components/lcd/parts";
import { useDisplay } from "@/components/marketing/use-display";
import { VISIT_TASKS, useVisit, useVisitSeconds } from "@/components/marketing/visit-session";

export function Hero() {
  const { visit } = useVisit();
  const display = useDisplay();
  const anchor = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);

  return (
    <section className="k-hero" id="top">
      <div className="k-stage">
        <KettleDisplay
          heat={visit.status === "running" ? 1 : WARM}
          night={display === "night"}
          anchorRef={anchor}
          copyRef={copy}
        />
        <div className="k-wrap k-stage-grid">
          <div ref={copy} className="k-stage-copy">
            <h1 className="k-h1">
              Put the
              <br />
              kettle on.
              <br />
              Get to work.
            </h1>
            <p className="k-lede">
              Kettles is a time tracker for freelancers. Pick a task and press start. The time stays on that task until
              you bill for it.
            </p>
            <div className="k-cta">
              <Link href="/auth" className="k-btn">
                Start free
              </Link>
              <span className="k-small">Free in beta. No card.</span>
            </div>
          </div>
          <div ref={anchor} className="k-anchor" />
        </div>
      </div>
      <Hob />
    </section>
  );
}

export function VisitClock() {
  return <Digits value={formatHMS(useVisitSeconds())} />;
}

function LoggedLine() {
  const seconds = useVisitSeconds();
  return (
    <>
      <p className="k-hob-now">{formatMinSec(seconds)} logged</p>
      <p className="k-small mt-1">Your draft is at the bottom of the page.</p>
    </>
  );
}

/** The hob the kettle stands on, and a working timer. */
function Hob() {
  const { visit, start, pause, stop, setTask } = useVisit();
  const { status } = visit;

  return (
    <div id="hob" className="k-hob k-inverse">
      <div className="k-wrap k-hob-row">
        {status === "idle" ? (
          <fieldset>
            <legend className="font-bold">What are you doing right now?</legend>
            <div className="k-pick">
              {VISIT_TASKS.map((task) => (
                <label key={task}>
                  <input type="radio" name="visit-task" value={task} checked={visit.task === task} onChange={() => setTask(task)} />
                  {task}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div aria-live="polite">
            {status === "logged" ? (
              <LoggedLine />
            ) : (
              <>
                <p className="k-hob-now">{visit.task}</p>
                <p className="k-small mt-1">{status === "running" ? "On the clock" : "Paused"}</p>
              </>
            )}
          </div>
        )}
        <VisitClock />
        <div className="k-hob-act">
          {status === "idle" && (
            <>
              <span className="k-small max-w-[17ch] lg:text-right">Works here. Nothing is saved or sent.</span>
              <button type="button" className="k-btn" onClick={start}>
                Start
              </button>
            </>
          )}
          {status === "running" && (
            <>
              <button type="button" className="k-btn" data-quiet="" onClick={pause}>
                Pause
              </button>
              <button type="button" className="k-btn" onClick={stop}>
                Stop
              </button>
            </>
          )}
          {status === "paused" && (
            <>
              <button type="button" className="k-btn" data-quiet="" onClick={stop}>
                Stop
              </button>
              <button type="button" className="k-btn" onClick={start}>
                Resume
              </button>
            </>
          )}
          {status === "logged" && (
            <>
              <button type="button" className="k-btn" data-quiet="" onClick={start}>
                Keep going
              </button>
              <a href="#draft" className="k-btn">
                See the draft
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Where the page already shows the clock, so the dock stays out of the way. */
const CLOCKS_ON_PAGE = ["hob", "scene", "draft"];

/** Follows the page while a session is open. Like the desktop overlay, it can be dragged aside. */
export function Dock() {
  const { visit, start, pause } = useVisit();
  const [covered, setCovered] = useState(true);
  const offset = useRef({ x: 0, y: 0 });
  const open = visit.status === "running" || visit.status === "paused";

  useEffect(() => {
    const showing = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) showing.add(entry.target);
        else showing.delete(entry.target);
      }
      setCovered(showing.size > 0);
      // Whatever is under the 72px nav is not on show. One more, because touching counts.
    }, { rootMargin: "-73px 0px 0px 0px" });
    for (const id of CLOCKS_ON_PAGE) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("button")) return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    const from = { x: event.clientX - offset.current.x, y: event.clientY - offset.current.y };
    // Keep it on screen, whichever way it is thrown.
    const room = {
      left: offset.current.x - box.left,
      right: offset.current.x + window.innerWidth - box.right,
      up: offset.current.y - box.top,
      down: offset.current.y + window.innerHeight - box.bottom,
    };
    const move = (next: PointerEvent) => {
      offset.current = {
        x: Math.min(room.right, Math.max(room.left, next.clientX - from.x)),
        y: Math.min(room.down, Math.max(room.up, next.clientY - from.y)),
      };
      el.style.setProperty("--dx", `${offset.current.x}px`);
      el.style.setProperty("--dy", `${offset.current.y}px`);
    };
    const drop = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", drop);
      el.removeEventListener("pointercancel", drop);
    };
    el.setPointerCapture(event.pointerId);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", drop);
    el.addEventListener("pointercancel", drop);
  };

  if (!open || covered) return null;
  const running = visit.status === "running";
  const position = { "--dx": `${offset.current.x}px`, "--dy": `${offset.current.y}px` } as React.CSSProperties;
  return (
    <aside className="k-dock" aria-label="Your session">
      <div onPointerDown={drag} style={position}>
        <Cat state={running ? "working" : "drowsy"} scale={0.5} beat={running ? 300 : 800} />
        <div className="k-box k-dock-body">
          <div>
            <p>{visit.task}</p>
            <VisitClock />
          </div>
          <button type="button" onClick={running ? pause : start} aria-label={running ? "Pause" : "Resume"}>
            {running ? <Pause size={18} weight="fill" /> : <Play size={18} weight="fill" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
