"use client";

import { formatDuration, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClientRollup, ReportTotals } from "@/lib/report/data";
import { ReportEmptyState } from "./ReportCard";

const GRID = "grid grid-cols-[minmax(0,1fr)_110px_110px_120px_120px] items-center";

interface ClientsTableProps {
  clients: ClientRollup[];
  totals: ReportTotals;
  onOpenClient?: (clientId: string) => void;
}

export function ClientsTable({ clients, totals, onOpenClient }: ClientsTableProps) {
  if (clients.length === 0) {
    return <ReportEmptyState message="No sessions logged for this period." />;
  }

  return (
    <>
      <div className="flex flex-col md:hidden">
        {clients.map((client) => {
          const pct = totals.totalSeconds > 0 ? ((client.seconds / totals.totalSeconds) * 100).toFixed(1) : "0";
          return (
            <button
              key={client.id}
              type="button"
              onClick={() => onOpenClient?.(client.id)}
              className="flex w-full flex-col gap-2 px-4 py-3 text-left"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: client.color }} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-text-primary">{client.name}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-text-secondary">{formatDuration(client.seconds)}</span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pl-4 text-[12px] text-text-muted">
                <span>{pct}%</span>
                <span>{client.billableSeconds > 0 ? formatDuration(client.billableSeconds) : "No billable"}</span>
                <span>{client.unbilledSeconds > 0 ? `${formatDuration(client.unbilledSeconds)} unbilled` : "Closed"}</span>
                <span>{client.earningsCents > 0 ? formatCurrency(client.earningsCents) : "–"}</span>
              </div>
            </button>
          );
        })}
        <div className="flex items-center justify-between px-4 py-3" style={{ background: "var(--surface-mid)" }}>
          <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-faint">Total</span>
          <span className="text-[13px] font-semibold tabular-nums text-text-primary">
            {formatDuration(totals.totalSeconds)}
            {totals.earningsCents > 0 ? ` · ${formatCurrency(totals.earningsCents)}` : ""}
          </span>
        </div>
      </div>

      <div className="hidden flex-col md:flex">
        <div
          className={cn(GRID, "px-5 py-2")}
          style={{ borderBottom: "1px solid var(--border-subtle)", background: "var(--surface-mid)" }}
        >
          <HeaderCell>Client</HeaderCell>
          <HeaderCell>Duration</HeaderCell>
          <HeaderCell>Billable</HeaderCell>
          <HeaderCell>Unbilled</HeaderCell>
          <HeaderCell>Earnings</HeaderCell>
        </div>
        {clients.map((client) => (
          <button
            key={client.id}
            type="button"
            onClick={() => onOpenClient?.(client.id)}
            className={cn(GRID, "w-full px-5 py-3 hover:bg-surface-mid transition-colors text-left")}
            style={{ borderBottom: "1px solid var(--border-subtle)" }}
          >
            <div className="flex items-center gap-2.5 min-w-0 pr-3">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: client.color }} />
              <span className="text-[13px] font-medium text-text-primary truncate">{client.name}</span>
            </div>
            <span className="text-[13px] tabular-nums text-text-secondary">{formatDuration(client.seconds)}</span>
            <span className="text-[12px] tabular-nums text-text-muted">
              {client.billableSeconds > 0 ? formatDuration(client.billableSeconds) : "–"}
            </span>
            <span className="text-[13px] tabular-nums text-text-secondary">
              {client.unbilledSeconds > 0 ? formatDuration(client.unbilledSeconds) : "–"}
              {client.unbilledEarningsCents > 0 && (
                <span className="block text-[11px] text-text-faint">
                  {formatCurrency(client.unbilledEarningsCents)}
                </span>
              )}
            </span>
            <span className="text-[13px] tabular-nums text-text-secondary">
              {client.earningsCents > 0 ? formatCurrency(client.earningsCents) : "–"}
            </span>
          </button>
        ))}
        <div className={cn(GRID, "px-5 py-3")} style={{ background: "var(--surface-mid)" }}>
          <span className="text-[12px] uppercase tracking-[0.04em] font-semibold text-text-faint">Total</span>
          <span className="text-[13px] tabular-nums font-semibold text-text-primary">
            {formatDuration(totals.totalSeconds)}
          </span>
          <span className="text-[13px] tabular-nums font-semibold text-text-primary">
            {totals.billableSeconds > 0 ? formatDuration(totals.billableSeconds) : "–"}
          </span>
          <span className="text-[13px] tabular-nums font-semibold text-text-primary">
            {totals.unbilledSeconds > 0 ? formatDuration(totals.unbilledSeconds) : "–"}
          </span>
          <span className="text-[13px] tabular-nums font-semibold text-text-primary">
            {totals.earningsCents > 0 ? formatCurrency(totals.earningsCents) : "–"}
          </span>
        </div>
      </div>
    </>
  );
}

function HeaderCell({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] uppercase tracking-[0.05em] text-text-faint font-medium">
      {children}
    </span>
  );
}
