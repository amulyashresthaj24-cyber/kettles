"use client";

import { useEffect, useRef, useState } from "react";
import { CaretDown, List, SquaresFour } from "@/components/ui/icon";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";
import { Select } from "@/components/ui/select";
import { isOverlayOpen, isTypingTarget } from "@/lib/key-events";
import {
  DEFAULT_TASK_VIEW,
  GROUPING_LABELS,
  ORDERING_LABELS,
  parseTaskView,
  type TaskGrouping,
  type TaskOrdering,
  type TaskViewOptions,
} from "@/lib/task-view";
import { cn } from "@/lib/utils";
import { Kbd } from "./Kbd";

const STORAGE_KEY = "flowmate-task-view";

/** The view is a habit of this device, so it stays in localStorage. */
export function useTaskView() {
  const [view, setView] = useState<TaskViewOptions>(DEFAULT_TASK_VIEW);
  useEffect(() => {
    try {
      setView(parseTaskView(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      // Storage blocked: the defaults work.
    }
  }, []);
  const update = (patch: Partial<TaskViewOptions>) => {
    const next = { ...view, ...patch };
    setView(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Not saved; it still applies until the page closes.
    }
  };
  return [view, update] as const;
}

export function TaskDisplayMenu({
  view,
  onChange,
}: {
  view: TaskViewOptions;
  onChange: (patch: Partial<TaskViewOptions>) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const changed = (Object.keys(view) as (keyof TaskViewOptions)[]).some(
    (key) => key !== "layout" && view[key] !== DEFAULT_TASK_VIEW[key]
  );

  const latest = useRef({ view, onChange });
  latest.current = { view, onChange };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.altKey) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.shiftKey && event.key.toLowerCase() === "b" && !isOverlayOpen()) {
        event.preventDefault();
        const { view: v, onChange: change } = latest.current;
        change({ layout: v.layout === "board" ? "list" : "board" });
      } else if (!mod && event.shiftKey && event.key.toLowerCase() === "v" && !isOverlayOpen()) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-surface-raised px-2.5 text-[13px] font-medium text-text-secondary transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring max-md:h-11",
          open && "bg-surface-mid text-text-primary"
        )}
      >
        {view.layout === "board" ? <SquaresFour size={14} aria-hidden /> : <List size={14} aria-hidden />}
        Display
        {changed && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="Changed from default" />}
        <CaretDown size={10} className="text-text-faint" aria-hidden />
      </button>
      <AnchoredOverlay
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        minWidth={280}
        maxHeight={420}
        contentHeight={260}
        gap={4}
        padded={false}
      >
        <div ref={panelRef} role="dialog" aria-label="Display options" className="flex flex-col gap-3 p-3">
          <div role="group" aria-label="Layout" className="grid grid-cols-2 gap-1 rounded-control bg-surface-mid p-1">
            {(["list", "board"] as const).map((layout) => (
              <button
                key={layout}
                type="button"
                aria-pressed={view.layout === layout}
                onClick={() => onChange({ layout })}
                className={cn(
                  "flex h-8 items-center justify-center gap-1.5 rounded-sm text-[13px] font-medium transition-colors duration-fast focus-ring max-md:h-11",
                  view.layout === layout
                    ? "bg-surface-raised text-text-primary shadow-elevation-1"
                    : "text-text-muted hover:text-text-primary"
                )}
              >
                {layout === "list" ? <List size={14} aria-hidden /> : <SquaresFour size={14} aria-hidden />}
                {layout === "list" ? "List" : "Board"}
              </button>
            ))}
          </div>

          {view.layout === "list" && (
            <Row label="Group by">
              <Select size="sm" value={view.grouping} onChange={(e) => onChange({ grouping: e.target.value as TaskGrouping })}>
                {Object.entries(GROUPING_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Row>
          )}
          <Row label="Order by">
            <Select size="sm" value={view.ordering} onChange={(e) => onChange({ ordering: e.target.value as TaskOrdering })}>
              {Object.entries(ORDERING_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Row>
          {view.layout === "list" && (
            <Row label="Show done">
              <button
                type="button"
                role="switch"
                aria-checked={view.showDone}
                aria-label="Show done tasks"
                onClick={() => onChange({ showDone: !view.showDone })}
                className={cn(
                  "ml-auto flex h-5 w-9 items-center rounded-full border p-0.5 transition-colors duration-fast focus-ring",
                  view.showDone ? "border-accent bg-accent" : "border-border bg-surface-mid"
                )}
              >
                <span
                  className={cn(
                    "h-3.5 w-3.5 rounded-full transition-transform duration-fast",
                    view.showDone ? "translate-x-4 bg-[var(--on-accent)]" : "bg-text-muted"
                  )}
                />
              </button>
            </Row>
          )}

          <div className="flex h-7 items-center justify-between border-t border-border-subtle pt-2 text-[12px] text-text-faint">
            <span className="flex items-center gap-1.5 max-md:hidden">
              <Kbd keys={["mod", "B"]} /> list or board
            </span>
            {changed && (
              <button
                type="button"
                onClick={() => onChange({ ...DEFAULT_TASK_VIEW, layout: view.layout })}
                className="ml-auto rounded-sm px-1.5 py-0.5 font-medium text-text-muted hover:text-text-primary focus-ring"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </AnchoredOverlay>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-3">
      <span className="flex-1 text-[13px] text-text-secondary">{label}</span>
      <div className="flex w-[148px] shrink-0 [&>.relative]:w-full">{children}</div>
    </div>
  );
}
