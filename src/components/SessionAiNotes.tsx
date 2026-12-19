"use client";

/**
 * Notes-style readout of what AI did in a session.
 *
 * This is not a second timer. Live runs and closed segments render as a short
 * list under the clock so the focus ring stays the only time surface.
 */

import { Robot } from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import {
  agentDisplayName,
  listDetectedAgents,
} from "@/lib/agent-runs";
import { isAgentTrackingEnabled } from "@/lib/draft-sessions";
import { formatDuration } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { AgentSegment, Session } from "@/lib/types";

function segmentSeconds(seg: AgentSegment, now: number) {
  const end = seg.endedAt ?? now;
  return Math.max(0, Math.floor((end - seg.startedAt) / 1000));
}

function statusLabel(status: AgentSegment["status"]) {
  if (status === "running") return "working";
  if (status === "error") return "error";
  if (status === "cancelled") return "cancelled";
  if (status === "stale") return "ended without a finish signal";
  return "finished";
}

export function SessionAiNotes({
  session,
  includeLive = false,
}: {
  session?: Session;
  includeLive?: boolean;
}) {
  const preferences = useApp((s) => s.preferences);
  const agentRuns = useApp((s) => s.agentRuns);
  const trackingOn = isAgentTrackingEnabled(preferences);
  const live = includeLive && trackingOn ? listDetectedAgents(agentRuns) : [];
  const now = useNow(1000, live.length > 0);
  const closed = trackingOn ? session?.agentSegments ?? [] : [];

  if (!trackingOn) return null;
  if (live.length === 0 && closed.length === 0) return null;

  const liveIds = new Set(live.map((seg) => seg.runId));
  const rows = [
    ...live,
    ...closed.filter((seg) => !liveIds.has(seg.runId)),
  ];

  return (
    <section className="flex w-full max-w-[520px] flex-col gap-2">
      <div className="flex items-center gap-2">
        <Robot size={14} className="text-text-muted" />
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted">
          What AI did
        </h2>
      </div>
      <ul className="flex flex-col overflow-hidden rounded-xl" style={{ background: "var(--surface)", border: "1px solid var(--border-subtle)" }}>
        {rows.map((seg, index) => {
          const name = agentDisplayName(seg.agent);
          const what = seg.label?.trim() || "a run";
          return (
            <li key={seg.runId}>
              <div className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-text-primary">
                    {name} · {what}
                  </p>
                  <p className="text-[12px] text-text-muted">{statusLabel(seg.status)}</p>
                </div>
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-text-secondary">
                  {formatDuration(segmentSeconds(seg, now))}
                </span>
              </div>
              {index < rows.length - 1 && (
                <div className="mx-4 h-px" style={{ background: "var(--border-subtle)" }} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
