"use client";

import { useEffect, useState } from "react";
import { describeSessionSites, liveBrowserLine } from "@/lib/browser-activity";
import { getAppUsageSummary, isDesktop } from "@/lib/desktop";
import { useApp } from "@/lib/store-supabase";

/**
 * Local browser-site context for the timer.
 * The finish variant can copy hostnames into a session note. That click is
 * the only path that saves them with the session.
 */
export function SessionBrowserSites({ variant }: { variant: "live" | "finish" }) {
  const appOn = useApp((s) => s.preferences?.appUsageTrackingEnabled === true);
  const sitesOn = useApp((s) => s.preferences?.browserSiteTrackingEnabled === true);
  const addSessionNote = useApp((s) => s.addSessionNote);
  const session = useApp((s) => {
    const id = s.activeSessionId;
    return id ? s.sessions.find((item) => item.id === id) : undefined;
  });
  const [live, setLive] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ line: string; note: string } | null>(null);
  const [added, setAdded] = useState(false);

  const sessionId = session?.id;
  const startedAt = session?.startedAt;
  const sessionState = session?.state;

  useEffect(() => {
    setAdded(false);
  }, [sessionId]);

  useEffect(() => {
    if (!isDesktop() || !appOn || !sitesOn || !sessionId || startedAt == null) {
      setLive(null);
      setSummary(null);
      return;
    }
    if (variant === "finish" && sessionState !== "finishing") {
      setSummary(null);
      return;
    }
    if (variant === "live" && (sessionState === "finishing" || sessionState === "confirmed")) {
      setLive(null);
      return;
    }

    let cancelled = false;
    const load = () => {
      void getAppUsageSummary(startedAt, Date.now()).then((spans) => {
        if (cancelled) return;
        const mine = spans.filter((span) => span.sessionId === sessionId);
        if (variant === "live") setLive(liveBrowserLine(mine));
        else setSummary(describeSessionSites(mine));
      });
    };
    load();
    const id =
      variant === "live"
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") load();
          }, 5_000)
        : window.setTimeout(load, 400);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.clearTimeout(id);
    };
  }, [variant, appOn, sitesOn, sessionId, startedAt, sessionState]);

  if (variant === "live") {
    if (!live) return null;
    return <p className="text-center text-[12px] text-text-muted">{live}</p>;
  }

  if (!summary) return null;
  const alreadyNoted = (session?.notes ?? []).some((note) => note.text.startsWith("Sites:"));
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <p className="text-[12px] text-text-secondary">{summary.line}</p>
      <p className="text-[11px] text-text-faint">
        Hostnames stay on this PC. Adding a note saves them with the session.
      </p>
      {!added && !alreadyNoted && (
        <button
          type="button"
          className="text-[12px] text-text-muted transition-colors hover:text-text-primary"
          onClick={() => {
            void addSessionNote(summary.note).then((saved) => {
              if (saved) setAdded(true);
            });
          }}
        >
          Add sites to this note
        </button>
      )}
    </div>
  );
}
