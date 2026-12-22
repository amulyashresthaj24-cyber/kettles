"use client";

import { useState, useRef, useEffect } from "react";
import { CaretLeft, CaretRight, CalendarBlank } from "@/components/ui/icon";
import { toLocalDateString } from "@/lib/billed";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface DatePickerProps {
  value: string;
  onChange: (date: string) => void;
  placeholder?: string;
}

export function DatePicker({ value, onChange, placeholder = "Due date" }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const anchorRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingDay = useRef<number | null>(null);

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
    anchorRef.current?.focus({ preventScroll: true });
  };

  const selectedDate = value
    ? (() => {
        const [yyyy, mm, dd] = value.split("-").map(Number);
        return new Date(yyyy, mm - 1, dd);
      })()
    : null;

  // Sync current month when modal opens or value changes
  useEffect(() => {
    if (open) {
      if (value) {
        const [yyyy, mm, dd] = value.split("-").map(Number);
        const d = new Date(yyyy, mm - 1, dd);
        setCurrentMonth(new Date(d.getFullYear(), d.getMonth(), 1));
      } else {
        const today = new Date();
        setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
      }
    }
  }, [open, value]);

  function getDaysInMonth(date: Date) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  }

  function getFirstDayOfMonth(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  }

  function isSameDay(a: Date, b: Date) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function handleDayClick(day: number) {
    const newDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    pick(toLocalDateString(newDate));
  }

  function handlePrev() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  }

  function handleNext() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  }

  const daysInMonth = getDaysInMonth(currentMonth);
  const firstDay = getFirstDayOfMonth(currentMonth);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const emptyDays = Array.from({ length: firstDay }, (_, i) => i);

  const today = new Date();
  const inMonth = (date: Date) =>
    date.getFullYear() === currentMonth.getFullYear() && date.getMonth() === currentMonth.getMonth();
  const focusDay =
    selectedDate && inMonth(selectedDate) ? selectedDate.getDate() : inMonth(today) ? today.getDate() : 1;

  const focusCell = (day: number) =>
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus({ preventScroll: true });

  // Set by an arrow key that leaves the month, and used once the next one is drawn.
  useEffect(() => {
    if (!open || pendingDay.current === null) return;
    focusCell(pendingDay.current);
    pendingDay.current = null;
  }, [open, currentMonth]);

  useEffect(() => {
    if (!open) return;
    // The panel is placed after a first pass, so its cells exist a frame later.
    const raf = requestAnimationFrame(() =>
      gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    );
    return () => cancelAnimationFrame(raf);
  }, [open]);

  function handleGridKey(event: React.KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    const from = Number((event.target as HTMLElement).dataset.day);
    if (!move || !from) return;
    event.preventDefault();
    event.stopPropagation();
    const next = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), from + move);
    if (inMonth(next)) {
      focusCell(next.getDate());
      return;
    }
    pendingDay.current = next.getDate();
    setCurrentMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  const displayValue = selectedDate
    ? selectedDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
    : "";

  return (
    <div>
      <button
        ref={anchorRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-7 items-center gap-1.5 rounded-full border border-border-subtle px-2 text-[12px] font-medium text-text-secondary transition-colors duration-fast hover:bg-surface-mid focus-ring max-md:h-9"
      >
        <CalendarBlank size={12} className="text-text-muted shrink-0" />
        <span>{displayValue || placeholder}</span>
      </button>

      <AnchoredOverlay
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        prefer="top"
        minWidth={288}
        maxHeight={400}
        contentHeight={340}
        padded={false}
        className="p-3"
      >
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous month"
              className="w-7 h-7 flex items-center justify-center rounded-md transition-colors duration-fast hover:bg-surface-mid focus-ring-inset"
              style={{ color: "var(--text-muted)" }}
            >
              <CaretLeft size={16} />
            </button>
            <span className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
              {MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </span>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next month"
              className="w-7 h-7 flex items-center justify-center rounded-md transition-colors duration-fast hover:bg-surface-mid focus-ring-inset"
              style={{ color: "var(--text-muted)" }}
            >
              <CaretRight size={16} />
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {DAYS_SHORT.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-medium uppercase tracking-wider"
                style={{ color: "var(--text-faint)" }}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days grid */}
          <div ref={gridRef} role="group" aria-label="Days" className="grid grid-cols-7 gap-1" onKeyDown={handleGridKey}>
            {emptyDays.map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {days.map((day) => {
              const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
              const isSelected = selectedDate && isSameDay(date, selectedDate);
              const isToday = isSameDay(date, new Date());

              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  // One tab stop; the arrow keys move between days.
                  tabIndex={day === focusDay ? 0 : -1}
                  aria-label={date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                  aria-current={isToday ? "date" : undefined}
                  onClick={() => handleDayClick(day)}
                  className="h-8 w-8 rounded-md text-[12px] font-medium tabular-nums transition-colors duration-fast hover:shadow-[inset_0_0_0_1px_var(--border)] focus-ring-inset"
                  style={{
                    background: isSelected ? "var(--accent)" : isToday ? "var(--surface-mid)" : "transparent",
                    color: isSelected ? "var(--on-accent)" : isToday ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2">
            <button
              type="button"
              onClick={() => pick(toLocalDateString(new Date()))}
              className="h-7 rounded-md px-2 text-[12px] font-medium text-text-secondary transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring-inset"
            >
              Today
            </button>
            {selectedDate && (
              <button
                type="button"
                onClick={() => pick("")}
                className="h-7 rounded-md px-2 text-[12px] font-medium text-text-muted transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring-inset"
              >
                Clear
              </button>
            )}
          </div>
      </AnchoredOverlay>
    </div>
  );
}
