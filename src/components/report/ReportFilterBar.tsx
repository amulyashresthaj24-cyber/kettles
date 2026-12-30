"use client";

import { useRef, useState } from "react";
import { Briefcase, CaretDown, CaretLeft, CaretRight, CheckCircle, CurrencyDollar, FolderOpen, Tag } from "@/components/ui/icon";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";
import { cn } from "@/lib/utils";
import type { Client, Project } from "@/lib/types";
import type { BillableFilter, BilledFilter } from "@/lib/report/data";
import { isProjectArchived } from "@/lib/projects-list";
import { ProjectMark } from "@/components/ProjectMark";

export type PeriodMode = "week" | "month" | "year";

export interface PeriodCursors {
  week: number;
  month: number;
  year: number;
}

export interface ReportFilterState {
  periodMode: PeriodMode;
  cursors: PeriodCursors;
  projectId: string | null;
  clientId: string | null;
  tag: string | null;
  billable: BillableFilter;
  billed: BilledFilter;
}

interface ReportFilterBarProps {
  state: ReportFilterState;
  onChange: (patch: Partial<ReportFilterState>) => void;
  periodLabel: string;
  projects: Project[];
  clients: Client[];
  tagOptions: string[];
}

const BILLABLE_LABELS: Record<BillableFilter, string> = {
  all: "Billable + non-billable",
  billable: "Billable only",
  "non-billable": "Non-billable only",
};

const BILLED_LABELS: Record<BilledFilter, string> = {
  all: "Billed + unbilled",
  billed: "Already billed",
  unbilled: "Not yet billed",
};

export function ReportFilterBar({
  state,
  onChange,
  periodLabel,
  projects,
  clients,
  tagOptions,
}: ReportFilterBarProps) {
  const { periodMode, cursors, projectId, clientId, tag, billable, billed } = state;

  const handlePrev = () =>
    onChange({ cursors: { ...cursors, [periodMode]: cursors[periodMode] - 1 } });
  const handleNext = () =>
    onChange({ cursors: { ...cursors, [periodMode]: cursors[periodMode] + 1 } });

  const hasFilters = projectId || clientId || tag || billable !== "all" || billed !== "all";
  const activeProjects = projects.filter((p) => !isProjectArchived(p));

  return (
    <div className="flex flex-wrap items-center gap-3 py-3 border-b border-border-subtle">
      {/* Period mode pills */}
      <div className="flex w-full items-center gap-0 overflow-hidden rounded-md border border-border bg-surface-raised sm:w-auto sm:shrink-0">
        {(["week", "month", "year"] as PeriodMode[]).map((m) => (
          <button
            key={m}
            aria-pressed={periodMode === m}
            onClick={() => onChange({ periodMode: m })}
            className={cn(
              "min-h-11 flex-1 px-3 text-[12px] font-medium transition-colors capitalize sm:flex-none md:min-h-0 md:py-1.5",
              periodMode === m
                ? "bg-surface-mid text-text-primary"
                : "text-text-muted hover:text-text-secondary"
            )}
          >
            {m}
          </button>
        ))}
      </div>

      {/* Period navigator */}
      <div className="flex w-full items-center gap-0 overflow-hidden rounded-md border border-border bg-surface-raised sm:w-auto sm:shrink-0">
        <button
          onClick={handlePrev}
          className="min-h-11 px-2.5 text-text-muted transition-colors hover:bg-surface-mid hover:text-text-primary md:min-h-0 md:py-1.5"
          aria-label="Previous period"
        >
          <CaretLeft size={14} />
        </button>
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-x border-border min-w-[120px] justify-center">
          <span className="text-[13px] font-medium text-text-primary">{periodLabel}</span>
        </div>
        <button
          onClick={handleNext}
          className="min-h-11 px-2.5 text-text-muted transition-colors hover:bg-surface-mid hover:text-text-primary md:min-h-0 md:py-1.5"
          aria-label="Next period"
        >
          <CaretRight size={14} />
        </button>
      </div>

      <FilterDropdown
        icon={<Briefcase size={13} />}
        placeholder="Client"
        value={clientId}
        options={clients.map((c) => ({ value: c.id, label: c.name }))}
        allLabel="All clients"
        onSelect={(v) => onChange({ clientId: v })}
      />

      <FilterDropdown
        icon={<FolderOpen size={13} />}
        placeholder="Project"
        value={projectId}
        options={activeProjects.map((p) => ({
          value: p.id,
          label: p.name,
          leading: <ProjectMark project={p} size={14} />,
        }))}
        allLabel="All projects"
        onSelect={(v) => onChange({ projectId: v })}
      />

      <FilterDropdown
        icon={<Tag size={13} />}
        placeholder="Tag"
        value={tag}
        options={tagOptions.map((t) => ({ value: t, label: t }))}
        allLabel="All tags"
        ignoreCase
        onSelect={(v) => onChange({ tag: v })}
      />

      <FilterDropdown
        icon={<CurrencyDollar size={13} />}
        placeholder="Billable"
        value={billable === "all" ? null : billable}
        options={[
          { value: "billable", label: "Billable only" },
          { value: "non-billable", label: "Non-billable only" },
        ]}
        allLabel={BILLABLE_LABELS.all}
        onSelect={(v) => onChange({ billable: (v ?? "all") as BillableFilter })}
        selectedLabel={billable !== "all" ? BILLABLE_LABELS[billable] : undefined}
      />

      <FilterDropdown
        icon={<CheckCircle size={13} />}
        placeholder="Billed"
        value={billed === "all" ? null : billed}
        options={[
          { value: "unbilled", label: "Not yet billed" },
          { value: "billed", label: "Already billed" },
        ]}
        allLabel={BILLED_LABELS.all}
        onSelect={(v) => onChange({ billed: (v ?? "all") as BilledFilter })}
        selectedLabel={billed !== "all" ? BILLED_LABELS[billed] : undefined}
      />

      {hasFilters && (
        <button
          className="text-[12px] text-error hover:opacity-80 shrink-0"
          onClick={() =>
            onChange({ projectId: null, clientId: null, tag: null, billable: "all", billed: "all" })
          }
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

// ─── Dropdown ────────────────────────────────────────────────────────────────

interface FilterDropdownProps {
  icon: React.ReactNode;
  placeholder: string;
  value: string | null;
  options: { value: string; label: string; leading?: React.ReactNode }[];
  allLabel: string;
  onSelect: (value: string | null) => void;
  /** Custom label to show when a value is selected (defaults to option label). */
  selectedLabel?: string;
  /** Tag names can differ only by case. Other filters stay exact. */
  ignoreCase?: boolean;
}

function optionMatches(option: string, value: string, ignoreCase: boolean): boolean {
  return ignoreCase ? option.toLowerCase() === value.toLowerCase() : option === value;
}

function FilterDropdown({
  icon,
  placeholder,
  value,
  options,
  allLabel,
  onSelect,
  selectedLabel,
  ignoreCase = false,
}: FilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  const selected = value != null ? options.find((o) => optionMatches(o.value, value, ignoreCase)) : undefined;
  const currentLabel = value != null ? selectedLabel ?? selected?.label ?? placeholder : placeholder;

  return (
    <div className="w-full sm:w-auto sm:shrink-0">
      <button
        ref={anchorRef}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex min-h-11 w-full items-center gap-1.5 rounded-md border px-3 text-[13px] transition-colors sm:w-auto md:min-h-0 md:py-1.5",
          value || open
            ? "border-accent/20 bg-accent/10 text-accent font-semibold"
            : "border-border-subtle bg-surface-mid/40 text-text-secondary hover:text-text-primary hover:bg-surface-mid/60"
        )}
      >
        {selected?.leading ?? icon}
        <span className="max-w-[140px] truncate">{currentLabel}</span>
        <CaretDown size={11} className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      <AnchoredOverlay
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        minWidth={192}
      >
          <button
            aria-pressed={value == null}
            className={cn(
              "w-full text-left rounded-md px-2.5 py-1.5 text-[12px] hover:bg-surface-mid transition-colors",
              value == null ? "text-accent font-medium" : "text-text-secondary"
            )}
            onClick={() => {
              onSelect(null);
              setOpen(false);
            }}
          >
            {allLabel}
          </button>
          {options.map((opt) => (
            <button
              key={opt.value}
              aria-pressed={value != null && optionMatches(opt.value, value, ignoreCase)}
              className={cn(
                "w-full text-left rounded-md px-2.5 py-1.5 text-[12px] hover:bg-surface-mid transition-colors flex items-center gap-2",
                value != null && optionMatches(opt.value, value, ignoreCase) ? "text-accent font-medium" : "text-text-secondary"
              )}
              onClick={() => {
                onSelect(opt.value);
                setOpen(false);
              }}
            >
              {opt.leading}
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
          {options.length === 0 && (
            <div className="px-2.5 py-1.5 text-[12px] text-text-faint">Nothing to filter by yet.</div>
          )}
      </AnchoredOverlay>
    </div>
  );
}
