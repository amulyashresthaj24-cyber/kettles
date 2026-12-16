"use client";

import { Children, useId, type ReactNode } from "react";
import { CaretDown, CaretLeft, CaretRight, MagnifyingGlass, X } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

const TILE_TONE = {
  accent: "bg-accent",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-success",
  error: "bg-error",
} as const;

export type TileTone = keyof typeof TILE_TONE;

const rowHover =
  "transition-colors duration-fast ease-out-soft hover:bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]";

export function SettingsColumn({ children }: { children: ReactNode }) {
  return <div className="flex w-full max-w-2xl flex-col pb-16 md:pb-6">{children}</div>;
}

export function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      {title ? <h2 className="px-4 pb-2 pt-6 text-[13px] text-text-muted">{title}</h2> : null}
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

export function SettingsGroup({
  children,
  footer,
  footerId,
  inset = "label",
}: {
  children: ReactNode;
  footer?: string;
  footerId?: string;
  /** Where the hairline between rows begins. */
  inset?: "label" | "icon" | "edge";
}) {
  const items = Children.toArray(children);
  if (items.length === 0) return null;
  const insetClass = inset === "icon" ? "before:left-14" : inset === "edge" ? "before:left-0" : "before:left-4";
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl bg-surface-raised">
        {items.map((child, index) => (
          <div
            key={index}
            className={cn(
              "relative",
              index > 0 &&
                cn("before:absolute before:right-0 before:top-0 before:h-px before:bg-border-subtle", insetClass)
            )}
          >
            {child}
          </div>
        ))}
      </div>
      {footer ? (
        <p id={footerId} className="px-4 text-[13px] leading-snug text-text-muted">
          {footer}
        </p>
      ) : null}
    </div>
  );
}

export function IconTile({ tone, children }: { tone: TileTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-[var(--on-accent)]",
        TILE_TONE[tone]
      )}
    >
      {children}
    </span>
  );
}

export function SettingsSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-xl bg-surface-mid px-3">
      <MagnifyingGlass size={16} className="shrink-0 text-text-faint" aria-hidden />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search"
        aria-label="Search settings"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-[16px] text-text-primary outline-none placeholder:text-text-faint"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="focus-ring rounded-full p-1 text-text-faint hover:text-text-primary"
        >
          <X size={14} aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

export function SettingsDetailHeader({
  title,
  backLabel,
  onBack,
}: {
  title: string;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-1 pb-4">
      <button
        type="button"
        onClick={onBack}
        className="focus-ring -ml-1.5 inline-flex w-fit items-center gap-0.5 rounded-md px-1.5 py-1 text-[16px] text-accent"
      >
        <CaretLeft size={18} weight="bold" aria-hidden />
        {backLabel}
      </button>
      <h1
        className="font-semibold text-text-primary"
        style={{
          fontSize: "var(--heading-xl-size)",
          fontWeight: "var(--heading-xl-weight)",
          lineHeight: "var(--heading-xl-line-height)",
          letterSpacing: "var(--heading-xl-letter-spacing)",
        }}
      >
        {title}
      </h1>
    </div>
  );
}

export function NavRow({
  icon,
  tone,
  label,
  value,
  onClick,
}: {
  icon: ReactNode;
  tone: TileTone;
  label: string;
  value?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("focus-ring flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left", rowHover)}
    >
      <IconTile tone={tone}>{icon}</IconTile>
      <span className="min-w-0 flex-1 truncate text-[16px] text-text-primary">{label}</span>
      {value ? <span className="max-w-[46%] truncate text-[15px] text-text-muted">{value}</span> : null}
      <CaretRight size={14} className="shrink-0 text-text-faint" aria-hidden />
    </button>
  );
}

export function DrillRow({
  label,
  value,
  onClick,
}: {
  label: string;
  value?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("focus-ring flex min-h-11 w-full items-center gap-3 px-4 text-left", rowHover)}
    >
      <span className="min-w-0 flex-1 truncate text-[16px] text-text-primary">{label}</span>
      {value ? <span className="truncate text-[15px] text-text-muted">{value}</span> : null}
      <CaretRight size={14} className="shrink-0 text-text-faint" aria-hidden />
    </button>
  );
}

export function ActionRow({
  label,
  onClick,
  tone = "accent",
  type = "button",
  disabled = false,
}: {
  label: string;
  onClick?: () => void;
  tone?: "accent" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "focus-ring flex min-h-11 w-full items-center px-4 text-left text-[16px]",
        rowHover,
        tone === "danger" ? "text-error" : "text-accent",
        disabled && "cursor-not-allowed opacity-40 hover:bg-transparent"
      )}
    >
      {label}
    </button>
  );
}

export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4 py-2">
      <span className="text-[16px] text-text-primary">{label}</span>
      <span className="ml-auto min-w-0 truncate text-[15px] text-text-muted">{value}</span>
    </div>
  );
}

export function Switch({
  id,
  checked,
  onChange,
  disabled,
  describedBy,
}: {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "focus-ring relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-fast ease-out-soft",
        checked ? "bg-accent" : "bg-border",
        disabled && "cursor-not-allowed opacity-40"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-[2px] top-[2px] h-[27px] w-[27px] rounded-full bg-[var(--on-accent)] shadow-elevation-1 transition-transform duration-fast ease-out-soft",
          checked ? "translate-x-[20px]" : "translate-x-0"
        )}
      />
    </button>
  );
}

export function SwitchRow({
  id,
  label,
  labelId,
  checked,
  onChange,
  disabled,
  describedBy,
}: {
  id: string;
  label: string;
  labelId?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4">
      <label
        id={labelId}
        htmlFor={id}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center text-[16px] text-text-primary"
      >
        {label}
      </label>
      <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} describedBy={describedBy} />
    </div>
  );
}

export function SelectRow({
  id,
  label,
  value,
  onChange,
  disabled,
  leading,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  leading?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-h-11 items-center gap-3 px-4", disabled && "opacity-50")}>
      {leading}
      <label htmlFor={id} className="shrink-0 text-[16px] text-text-primary">
        {label}
      </label>
      <div className="flex min-w-0 flex-1 items-center justify-end">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="max-w-full cursor-pointer appearance-none bg-transparent py-3 text-right text-[15px] text-text-muted outline-none disabled:cursor-not-allowed"
        >
          {children}
        </select>
        <CaretDown size={12} className="ml-1 shrink-0 text-text-faint" aria-hidden />
      </div>
    </div>
  );
}

export function TextRow({
  id,
  label,
  value,
  onChange,
  type = "text",
  disabled,
  autoComplete,
  placeholder,
  trailing,
  inputMode,
  numeric,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
  trailing?: ReactNode;
  inputMode?: "numeric" | "text" | "email" | "tel";
  numeric?: boolean;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4">
      <label htmlFor={id} className="shrink-0 text-[16px] text-text-primary">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "min-w-0 flex-1 bg-transparent py-3 text-right text-[15px] text-text-primary outline-none placeholder:text-text-faint disabled:opacity-60",
          numeric && "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        )}
      />
      {trailing}
    </div>
  );
}

export function StackField({
  id,
  label,
  value,
  onChange,
  type = "text",
  disabled,
  autoComplete,
  placeholder,
  trailing,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex flex-col px-4 py-2">
      <label htmlFor={id} className="text-[13px] text-text-muted">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type={type}
          value={value}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 min-w-0 flex-1 bg-transparent text-[16px] text-text-primary outline-none placeholder:text-text-faint disabled:opacity-60"
        />
        {trailing}
      </div>
    </div>
  );
}

export function SegmentedRow({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const labelId = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-4 py-2">
      <span id={labelId} className="text-[16px] text-text-primary">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="inline-flex rounded-lg bg-surface-mid p-0.5">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "focus-ring h-7 min-w-[64px] rounded-md px-3 text-[13px] font-medium capitalize transition-colors duration-fast",
                selected ? "bg-surface-raised text-text-primary shadow-elevation-1" : "text-text-muted"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AccountRow({
  name,
  email,
  onClick,
}: {
  name: string;
  email: string;
  onClick: () => void;
}) {
  const initial = (name || email || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("focus-ring flex w-full items-center gap-3 px-4 py-3 text-left", rowHover)}
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-[22px] font-semibold text-[var(--on-accent)]">
        {initial}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[20px] font-semibold leading-tight text-text-primary">{name || "Your name"}</span>
        <span className="mt-0.5 block truncate text-[13px] text-text-muted">{email || "No email"}</span>
      </span>
      <CaretRight size={14} className="shrink-0 text-text-faint" aria-hidden />
    </button>
  );
}
