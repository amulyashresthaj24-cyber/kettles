"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle, Pause, Play } from "@/components/ui/icon";
import { formatHMS } from "@/lib/format";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { useShallow } from "zustand/react/shallow";
import { useApp } from "@/lib/store-supabase";
import { resolvePetMascot, setCatTucked, useCatTucked } from "@/lib/use-analog";
import { useNow } from "@/lib/use-now";
import { Cat, Digits } from "./parts";

/**
 * The Analog cat, at home in the sidebar. It sits on the rule above Settings,
 * and keeps the clock while a session runs on a page that does not show it. A
 * click tucks it away, all but the ears and eyes, like the desktop pet.
 */
export function Companion() {
  const pathname = usePathname();
  const clockOnPage = pathname === "/timer" || pathname === "/dashboard";
  const { session, title } = useApp(
    useShallow((s) => {
      const session = s.activeSessionId ? s.sessions.find((x) => x.id === s.activeSessionId) : undefined;
      return {
        session,
        title: session ? s.tasks.find((t) => t.id === session.taskId)?.title : undefined,
      };
    })
  );
  const sessionLabel = session?.isDraft || session?.state === "draft" ? "Draft session" : (title ?? "Untitled task");
  const hasCat = useApp((s) => resolvePetMascot(true, s.preferences) === "cat");
  const pause = useApp((s) => s.pauseSession);
  const resume = useApp((s) => s.resumeSession);
  const idlePending = useApp((s) => !!s.pendingIdleRecoverySessionId);
  const running = session?.state === "running";
  const now = useNow(1000, running && !clockOnPage);
  const tucked = useCatTucked();
  const label = tucked ? "Show the cat" : "Hide the cat";
  const cat = hasCat && (
    <button
      type="button"
      className="lcd-companion-cat"
      data-tucked={tucked ? "" : undefined}
      aria-label={label}
      title={label}
      onClick={() => setCatTucked(!tucked)}
    >
      <Cat state={running ? "working" : "idle"} scale={0.25} beat={320} />
    </button>
  );

  if (!session || clockOnPage) {
    return cat ? <div className="lcd-companion" data-idle>{cat}</div> : null;
  }

  return (
    <div className="lcd-companion">
      {cat}
      <div className="lcd-hob lcd-companion-body">
        <Link href="/timer" aria-label={`${sessionLabel}, open timer`}>
          <p>{sessionLabel}</p>
          <Digits value={formatHMS(elapsedSecondsFor(session, now))} />
        </Link>
        <div>
          {session.state !== "finishing" && (
            <button
              type="button"
              onClick={() => (running ? pause() : resume())}
              disabled={!running && idlePending}
              aria-label={running ? "Pause session" : idlePending ? "Resolve idle time first" : "Resume session"}
            >
              {running ? <Pause size={14} weight="fill" aria-hidden /> : <Play size={14} weight="fill" aria-hidden />}
            </button>
          )}
          {idlePending ? (
            <span className="lcd-companion-finish" aria-label="Resolve idle time first" title="Resolve idle time first">
              <CheckCircle size={14} aria-hidden />
            </span>
          ) : (
            <Link href="/timer?finish=1" aria-label="Finish session" className="lcd-companion-finish">
              <CheckCircle size={14} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
