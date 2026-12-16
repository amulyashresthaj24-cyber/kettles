"use client";

import { useRef, useState } from "react";
import { CaretDown } from "@/components/ui/icon";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";
import { cn } from "@/lib/utils";

export interface PillOption<T extends string> {
  label: string;
  value: T;
  /** Tailwind classes for a status dot. */
  dot?: string;
  leading?: React.ReactNode;
}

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

  return (
    <div>
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex items-center gap-1.5 rounded-full bg-surface-raised px-3 py-1.5 text-[12px] font-medium text-text-secondary transition-colors hover:bg-surface-mid"
      >
        {selected?.leading ??
          (selected?.dot ? (
            <span className={cn("h-2 w-2 shrink-0 rounded-full", selected.dot)} />
          ) : (
            <span className="text-text-muted">{icon}</span>
          ))}
        <span className="max-w-[140px] truncate">{selected ? selected.label : label}</span>
        <CaretDown
          size={11}
          className={cn("text-text-faint transition-transform duration-fast", open && "rotate-180")}
        />
      </button>

      <AnchoredOverlay
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        prefer="top"
        minWidth={180}
      >
        <div role="listbox" aria-label={label}>
          {options.map((option) => (
            <button
              key={option.value || "none"}
              type="button"
              role="option"
              aria-selected={value === option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors",
                value === option.value
                  ? "bg-surface-mid font-medium text-text-primary"
                  : "text-text-secondary hover:bg-surface-mid hover:text-text-primary"
              )}
            >
              {option.leading ??
                (option.dot && <span className={cn("h-2 w-2 shrink-0 rounded-full", option.dot)} />)}
              <span className="truncate">{option.label}</span>
            </button>
          ))}
        </div>
      </AnchoredOverlay>
    </div>
  );
}
