"use client";

import { createContext, useContext, useMemo, useReducer } from "react";
import { useNow } from "@/lib/use-now";
import { visitReducer, visitSeconds, type Visit } from "@/lib/visit-draft";

/** What the visitor can put on the clock. The first is preselected. */
export const VISIT_TASKS = [
  "Shopping for a time tracker",
  "Avoiding an invoice",
  "Quick break, honestly",
] as const;

const INITIAL: Visit = {
  status: "idle",
  task: VISIT_TASKS[0],
  rate: 60,
  startedAt: null,
  resumedAt: null,
  bankedSeconds: 0,
  notes: [],
};

type VisitApi = {
  visit: Visit;
  start: () => void;
  pause: () => void;
  stop: () => void;
  setTask: (task: string) => void;
  setRate: (rate: number) => void;
  /** Record something the visitor did. Ignored until the clock has been started. */
  note: (text: string) => void;
};

const VisitContext = createContext<VisitApi | null>(null);

export function VisitProvider({ children }: { children: React.ReactNode }) {
  const [visit, dispatch] = useReducer(visitReducer, INITIAL);
  const actions = useMemo(
    () => ({
      start: () => dispatch({ type: "start", at: Date.now() }),
      pause: () => dispatch({ type: "pause", at: Date.now() }),
      stop: () => dispatch({ type: "stop", at: Date.now() }),
      setTask: (task: string) => dispatch({ type: "task", task }),
      setRate: (rate: number) => dispatch({ type: "rate", rate }),
      note: (text: string) => dispatch({ type: "note", text }),
    }),
    []
  );
  const value = useMemo(() => ({ visit, ...actions }), [visit, actions]);
  return <VisitContext.Provider value={value}>{children}</VisitContext.Provider>;
}

export function useVisit(): VisitApi {
  const value = useContext(VisitContext);
  if (!value) throw new Error("useVisit needs a VisitProvider");
  return value;
}

/** Elapsed seconds, ticking only while the clock runs. Call it in the leaf that shows them. */
export function useVisitSeconds(): number {
  const { visit } = useVisit();
  const now = useNow(1000, visit.status === "running");
  return visitSeconds(visit, Math.max(now, visit.resumedAt ?? 0));
}
