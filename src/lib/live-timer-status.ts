import type { Session } from "./types";

/** Copy for an open timer. Paused and review clocks are not "running". */
export function liveTimerStatusLabel(
  session: Pick<Session, "state"> | undefined
): string | null {
  if (!session) return null;
  if (session.state === "running") return "Timer running";
  if (session.state === "finishing") return "Paused for review";
  if (session.state === "paused") return "Timer paused";
  return null;
}

export function liveTimerIsRunning(session: Pick<Session, "state"> | undefined): boolean {
  return session?.state === "running";
}
