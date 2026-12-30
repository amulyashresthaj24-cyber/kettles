import type { Session } from "./types";

export type TrayTimerState = "idle" | "running" | "paused" | "finishing";

/** Tray labels follow the live timer, including a session waiting for review. */
export function trayTimerState(
  session: Pick<Session, "state" | "paused"> | undefined
): TrayTimerState {
  if (!session) return "idle";
  if (session.state === "running") return "running";
  if (session.state === "finishing") return "finishing";
  if (session.paused || session.state === "paused") return "paused";
  return "idle";
}

/** Idle and review open the timer. Only a running or paused clock is toggled. */
export function trayTimerAction(state: TrayTimerState): "pause" | "resume" | "open" {
  if (state === "running") return "pause";
  if (state === "paused") return "resume";
  return "open";
}
