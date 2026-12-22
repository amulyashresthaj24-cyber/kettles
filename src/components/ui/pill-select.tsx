"use client";

import { useRef, useState } from "react";
import { CaretDown } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

export interface PillOption<T extends string> {
  label: string;
  value: T;
  /** Tailwind classes for a status dot. */
  dot?: string;
  leading?: React.ReactNode;
}

/** Past this many options the menu gets a filter field. */
const SEARCH_AT = 8;

/**
 * Compact footer menu used by the task and project dialogs. The list is
 * portaled so the dialog's own scrollport cannot clip it.
 */
export function PillSelect<T extends string>({
  value,
  onChange,
  options,
  icon,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: PillOption<T>[];
  icon?: React.ReactNode;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.value === value);
  const mark = (option: PillOption<T>) =>
    option.leading ??
    (option.dot ? <span className={cn("h-2 w-2 shrink-0 rounded-full", option.dot)} /> : undefined);

  return (
    <div>
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? "none"}`}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "flex h-7 items-center gap-1.5 rounded-full border border-border-subtle px-2 text-[12px] font-medium text-text-secondary transition-colors duration-fast hover:bg-surface-mid focus-ring max-md:h-9",
          open && "bg-surface-mid"
        )}
      >
        {(selected && mark(selected)) ?? <span className="text-text-muted">{icon}</span>}
        <span className="max-w-[140px] truncate">{selected ? selected.label : label}</span>
        <CaretDown size={10} className="text-text-faint" aria-hidden />
      </button>

      <Menu
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        label={label}
        minWidth={200}
        maxHeight={300}
        page={{
          searchPlaceholder: options.length > SEARCH_AT ? `Search ${label.toLowerCase()}...` : undefined,
          entries: options.map((option) => ({
            id: option.value || "none",
            label: option.label,
            icon: mark(option),
            checked: option.value === value,
            onSelect: () => onChange(option.value),
          })),
        }}
      />
    </div>
  );
}
