import * as React from "react";
import { cn } from "@/lib/utils";
import { CaretDown } from "@/components/ui/icon";
import { CheckMark } from "@/components/TaskGlyphs";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'size'> {
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "pill";
}

export const Select = React.forwardRef<HTMLDivElement, SelectProps>(
  ({ className, children, value, onChange, size = "md", variant = "default", ...props }, ref) => {
    const [open, setOpen] = React.useState(false);
    const containerRef = React.useRef<HTMLDivElement>(null);
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const listRef = React.useRef<HTMLDivElement>(null);
    const listboxId = React.useId();

    // Extract options
    const options: { value: string; label: React.ReactNode }[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === 'option') {
        options.push({
          value: child.props.value,
          label: child.props.children
        });
      }
    });

    // Prefer an exact match. Never silently fall back to options[0] when a
    // non-empty value is set but missing from the list — that made edit
    // dialogs show "Select task…" while a real taskId was already bound.
    const selectedOption =
      options.find((o) => o.value === value) ??
      (value ? { value, label: "Selected item" } : options[0]);

    const selectedIndex = options.findIndex((o) => o.value === value);
    const [activeIndex, setActiveIndex] = React.useState(selectedIndex < 0 ? 0 : selectedIndex);

    // Open onto the current selection, and keep the active option in view.
    React.useEffect(() => {
      if (!open) return;
      setActiveIndex(selectedIndex < 0 ? 0 : selectedIndex);
    }, [open, selectedIndex]);

    React.useEffect(() => {
      if (!open) return;
      listRef.current
        ?.querySelector(`[data-index="${activeIndex}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }, [open, activeIndex]);

    // Option labels can be elements (a project mark plus a name). Clone them
    // so the closed trigger and the open menu each get their own copy.
    const renderLabel = (label: React.ReactNode): React.ReactNode => {
      if (Array.isArray(label)) return label.map((child) => renderLabel(child));
      if (React.isValidElement(label)) return React.cloneElement(label);
      return label;
    };

    const commit = (index: number) => {
      const opt = options[index];
      if (!opt) return;
      onChange?.({ target: { value: opt.value } });
      setOpen(false);
      triggerRef.current?.focus();
    };

    // Arrow / Home / End / Enter / Escape. This is a custom listbox rendered
    // from buttons, so none of it comes for free the way it would on <select>.
    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (props.disabled) return;

      if (!open) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen(true);
        }
        return;
      }

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setActiveIndex((i) => Math.min(i + 1, options.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setActiveIndex((i) => Math.max(i - 1, 0));
          break;
        case "Home":
          e.preventDefault();
          setActiveIndex(0);
          break;
        case "End":
          e.preventDefault();
          setActiveIndex(options.length - 1);
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          commit(activeIndex);
          break;
        case "Escape":
          e.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
          break;
        case "Tab":
          setOpen(false);
          break;
      }
    };

    const isPill = variant === "pill";

    return (
      <div className={cn("relative", className)} ref={containerRef} onKeyDown={handleKeyDown}>
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex items-center justify-between font-normal select-none focus-ring",
            "transition-[border-color,background,box-shadow] duration-fast ease-out-soft",
            !isPill && "w-full bg-surface-mid text-text-primary rounded-control",
            isPill && "gap-1.5 px-3 py-1.5 rounded-full bg-surface-raised hover:bg-surface-mid text-[12px] font-medium text-text-secondary",
            !isPill && size === "sm" && "h-9 px-3 text-[13px]",
            !isPill && size === "md" && "h-9 px-3 text-[14px]",
            !isPill && size === "lg" && "h-10 px-4 text-[15px]",
            !isPill && "hover:bg-surface-raised",
            props.disabled && "cursor-not-allowed opacity-50"
          )}
          disabled={props.disabled}
        >
          <span className={cn("flex min-w-0 flex-1 items-center truncate text-left [&>*]:min-w-0 [&>*]:max-w-full", isPill && "max-w-[160px]")}>{renderLabel(selectedOption?.label)}</span>
          <CaretDown
            size={isPill ? 11 : (size === "sm" ? 14 : 16)}
            className={cn(
              "shrink-0 transition-transform duration-fast",
              isPill ? "text-text-faint" : "text-text-muted",
              open && "rotate-180"
            )}
            weight="regular"
          />
        </button>

        <AnchoredOverlay
          open={open && !props.disabled}
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          prefer={isPill ? "top" : "bottom"}
          matchWidth={!isPill}
          minWidth={isPill ? 160 : 180}
          className="p-0"
        >
          <div
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-activedescendant={`${listboxId}-${activeIndex}`}
            className="p-1"
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === value;
              const isActive = index === activeIndex;
              return (
                <button
                  key={opt.value}
                  id={`${listboxId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  type="button"
                  className={cn(
                    "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-text-primary outline-none max-md:min-h-11",
                    isActive && "bg-surface-mid"
                  )}
                  // Move, not enter: scrolling with the arrow keys must not
                  // hand the highlight to whatever slides under the pointer.
                  onMouseMove={() => index !== activeIndex && setActiveIndex(index)}
                  onClick={() => commit(index)}
                >
                  <span className="flex min-w-0 flex-1 items-center truncate">{renderLabel(opt.label)}</span>
                  {isSelected && <CheckMark size={14} className="shrink-0 text-accent" />}
                </button>
              );
            })}
          </div>
        </AnchoredOverlay>
      </div>
    );
  }
);
Select.displayName = "Select";
