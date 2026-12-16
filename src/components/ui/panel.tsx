import * as React from "react";

import { cn } from "@/lib/utils";
import { panelClass, ui, type PanelPadding, type PanelTone } from "@/components/ui/system";

type PanelProps = React.HTMLAttributes<HTMLElement> & {
  as?: "section" | "div" | "article";
  padding?: PanelPadding;
  tone?: PanelTone;
  interactive?: boolean;
};

/** Raised surface used for sections, lists, and settings groups. */
export function Panel({
  as: Tag = "section",
  padding = "xl",
  tone = "default",
  interactive = false,
  className,
  ...props
}: PanelProps) {
  return (
    <Tag
      className={panelClass({ padding, tone, interactive, className })}
      {...props}
    />
  );
}

type StatProps = {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  /** `value-first` is the dashboard. `label-first` is report KPIs. */
  layout?: "value-first" | "label-first";
  tone?: "default" | "positive";
  className?: string;
  style?: React.CSSProperties;
};

/** A single number with a label. Replaces hand-rolled stat cards. */
export function Stat({
  label,
  value,
  hint,
  icon,
  layout = "value-first",
  tone = "default",
  className,
  style,
}: StatProps) {
  const valueClass = cn(
    ui.statValue,
    "text-[18px] sm:text-[22px]",
    tone === "positive" && "text-success"
  );

  return (
    <div
      className={panelClass({
        padding: "xl",
        className: cn("relative flex flex-col gap-2", className),
      })}
      style={style}
    >
      {layout === "label-first" ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-text-muted">{label}</span>
          {icon}
        </div>
      ) : (
        icon && (
          <div className="absolute right-4 top-4 rounded-[7px] bg-accent-dim p-1.5" aria-hidden>
            {icon}
          </div>
        )
      )}
      {layout === "label-first" ? (
        <span className={valueClass}>{value}</span>
      ) : (
        <div className={cn("flex flex-col gap-1", icon && "pr-10")}>
          <span className={valueClass}>{value}</span>
          <span className={ui.statLabel}>{label}</span>
        </div>
      )}
      {hint && <span className={ui.statHint}>{hint}</span>}
    </div>
  );
}

/** Compact inset number, for a row of three inside a panel. */
export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn(ui.panelInset, "min-w-0 px-3 py-2")}>
      <p className="truncate text-[11px] text-text-faint">{label}</p>
      <p className="mt-1 truncate text-[13px] font-semibold tabular-nums text-text-primary">
        {value}
      </p>
    </div>
  );
}

type FieldProps = {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
};

/** Label, control, and either a hint or an error. One stack for forms. */
export function Field({ label, htmlFor, hint, error, children, className }: FieldProps) {
  return (
    <label htmlFor={htmlFor} className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-text-faint">
        {label}
      </span>
      {children}
      {error ? (
        <span className="text-[12px] text-error">{error}</span>
      ) : hint ? (
        <span className="text-[12px] text-text-muted">{hint}</span>
      ) : null}
    </label>
  );
}
