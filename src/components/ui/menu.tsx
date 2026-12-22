"use client";

import * as React from "react";
import { CaretLeft, CaretRight } from "@/components/ui/icon";
import { Kbd } from "@/components/Kbd";
import { CheckMark } from "@/components/TaskGlyphs";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";
import { rankBySearch } from "@/lib/command-search";
import type { PlaceOverlayOptions } from "@/lib/anchored-overlay";
import { cn } from "@/lib/utils";

export interface MenuEntry {
  id: string;
  label: string;
  keywords?: string;
  icon?: React.ReactNode;
  /** Muted text on the right, for a current value. */
  detail?: string;
  /** Shown on the right, and pressing a single key runs the entry. */
  keys?: string[];
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** Draws a line above this entry. */
  separated?: boolean;
  /** For toggles: run it and leave the menu open. */
  keepOpen?: boolean;
  onSelect?: () => void;
  submenu?: MenuPage;
}

export interface MenuPage {
  title?: string;
  /** Adds a filter field. Use it when the list can get long. */
  searchPlaceholder?: string;
  entries: MenuEntry[];
}

const ROW_HEIGHT = 32;

function pressedKeys(event: React.KeyboardEvent): string {
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return event.shiftKey && /^[A-Z]$/.test(key) ? `Shift+${key}` : key;
}

/** Follows `path` through submenus. Ids, not objects, so live data stays live. */
function resolvePage(root: MenuPage, path: string[]): MenuPage {
  return path.reduce<MenuPage>(
    (page, id) => page.entries.find((entry) => entry.id === id)?.submenu ?? page,
    root
  );
}

function MenuPanel({
  page: root,
  label,
  onClose,
}: {
  page: MenuPage;
  label: string;
  onClose: () => void;
}) {
  const [path, setPath] = React.useState<string[]>([]);
  const [query, setQuery] = React.useState("");
  const panelRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();

  const page = resolvePage(root, path);
  const entries = React.useMemo(() => rankBySearch(page.entries, query), [page.entries, query]);
  const [active, setActive] = React.useState(() =>
    Math.max(0, root.entries.findIndex((entry) => entry.checked))
  );

  // Focus comes in on open and goes back on close, unless choosing an entry
  // already moved it somewhere else.
  React.useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    return () => {
      // This runs before the panel leaves the page, so focus can still be in it.
      const now = document.activeElement;
      if (!now || now === document.body || panel?.contains(now)) previous?.focus?.({ preventScroll: true });
    };
  }, []);
  React.useLayoutEffect(() => {
    (inputRef.current ?? panelRef.current)?.focus({ preventScroll: true });
  }, [path]);

  React.useEffect(() => {
    panelRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const goTo = (nextPath: string[]) => {
    const next = resolvePage(root, nextPath);
    const cameFrom = path[path.length - 1];
    const back = nextPath.length < path.length;
    setPath(nextPath);
    setQuery("");
    setActive(
      Math.max(0, next.entries.findIndex((entry) => (back ? entry.id === cameFrom : entry.checked)))
    );
  };

  const run = (entry: MenuEntry | undefined) => {
    if (!entry || entry.disabled) return;
    if (entry.submenu) {
      goTo([...path, entry.id]);
      return;
    }
    if (!entry.keepOpen) onClose();
    entry.onSelect?.();
  };

  const step = (from: number, by: 1 | -1) => {
    for (let i = 1; i <= entries.length; i += 1) {
      const next = (from + by * i + entries.length * i) % entries.length;
      if (!entries[next].disabled) return next;
    }
    return from;
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const typing = page.searchPlaceholder !== undefined;
    if (event.key === "Escape") {
      if (path.length === 0) return; // AnchoredOverlay closes the menu
      event.stopPropagation();
      goTo(path.slice(0, -1));
      return;
    }
    // Everything else stays in the menu, away from page shortcuts.
    event.stopPropagation();
    if (event.key === "Tab") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (entries.length > 0) setActive((i) => step(i, event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key === "Enter" || (event.key === " " && !typing)) {
      event.preventDefault();
      run(entries[active]);
      return;
    }
    if (event.key === "ArrowRight" && !query && entries[active]?.submenu) {
      event.preventDefault();
      run(entries[active]);
      return;
    }
    if (path.length > 0 && !query && (event.key === "ArrowLeft" || event.key === "Backspace")) {
      event.preventDefault();
      goTo(path.slice(0, -1));
      return;
    }
    if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
    const pressed = pressedKeys(event);
    const byShortcut = entries.find((entry) => entry.keys?.join("+") === pressed);
    if (byShortcut) {
      event.preventDefault();
      run(byShortcut);
      return;
    }
    if (/^[a-z0-9]$/i.test(event.key)) {
      const letter = event.key.toLowerCase();
      const order = [...entries.slice(active + 1), ...entries.slice(0, active + 1)];
      const hit = order.find((entry) => !entry.disabled && entry.label.toLowerCase().startsWith(letter));
      if (hit) setActive(entries.indexOf(hit));
    }
  };

  const activeId = entries[active] ? `${listId}-${active}` : undefined;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      role={page.searchPlaceholder === undefined ? "menu" : undefined}
      aria-label={page.title ?? label}
      aria-activedescendant={page.searchPlaceholder === undefined ? activeId : undefined}
      className="outline-none"
    >
      {(path.length > 0 || page.title) && (
        <div className="flex h-8 items-center gap-1 px-2 text-[12px] font-medium text-text-muted">
          {path.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => goTo(path.slice(0, -1))}
              aria-label="Back"
              className="-ml-1 flex h-6 w-6 items-center justify-center rounded-sm hover:bg-surface-mid hover:text-text-primary"
            >
              <CaretLeft size={12} aria-hidden />
            </button>
          )}
          <span className="truncate">{page.title}</span>
        </div>
      )}
      {page.searchPlaceholder !== undefined && (
        <div className="sticky top-0 z-10 border-b border-border-subtle bg-surface-raised px-2 pb-1.5 pt-0.5">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-label={page.searchPlaceholder}
            placeholder={page.searchPlaceholder}
            className="h-7 w-full bg-transparent text-[13px] text-text-primary outline-none placeholder:text-text-faint"
          />
        </div>
      )}
      <div id={listId} role={page.searchPlaceholder === undefined ? "none" : "listbox"} className="p-1">
        {entries.length === 0 && <p className="px-2 py-2 text-[12px] text-text-muted">No matches</p>}
        {entries.map((entry, index) => (
          <React.Fragment key={entry.id}>
            {entry.separated && !query && index > 0 && (
              <div role="separator" className="-mx-1 my-1 h-px bg-border-subtle" />
            )}
            <button
              id={`${listId}-${index}`}
              data-index={index}
              type="button"
              tabIndex={-1}
              role={
                page.searchPlaceholder !== undefined
                  ? "option"
                  : entry.checked === undefined
                    ? "menuitem"
                    : "menuitemcheckbox"
              }
              aria-checked={page.searchPlaceholder === undefined ? entry.checked : undefined}
              aria-selected={page.searchPlaceholder !== undefined ? !!entry.checked : undefined}
              aria-haspopup={entry.submenu ? "menu" : undefined}
              disabled={entry.disabled}
              // Move, not enter: a list scrolling under a still pointer must not
              // steal the row the arrow keys are on.
              onMouseMove={() => active !== index && setActive(index)}
              onClick={() => run(entry)}
              className={cn(
                "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] outline-none max-md:min-h-11",
                "disabled:pointer-events-none disabled:opacity-40",
                entry.danger ? "text-error" : "text-text-primary",
                active === index && (entry.danger ? "bg-error-subtle" : "bg-surface-mid")
              )}
            >
              {entry.icon && (
                <span className={cn("flex w-4 shrink-0 justify-center", !entry.danger && "text-text-muted")}>
                  {entry.icon}
                </span>
              )}
              {/* The name never gives way to its current value. */}
              <span className={cn("truncate", entry.detail ? "mr-auto shrink-0" : "min-w-0 flex-1")}>{entry.label}</span>
              {entry.detail && (
                <span className="min-w-0 max-w-[110px] truncate text-[12px] text-text-faint">{entry.detail}</span>
              )}
              {entry.checked && <CheckMark size={14} className="shrink-0 text-accent" />}
              {entry.keys && <Kbd keys={entry.keys} className="max-md:hidden" />}
              {entry.submenu && <CaretRight size={12} className="shrink-0 text-text-faint" aria-hidden />}
            </button>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

/**
 * The one menu: row actions, right-click, pickers and "more" buttons. Arrow
 * keys, Enter, first-letter jump and the shortcuts printed on the rows all
 * work, and a submenu replaces the list in place so it fits a phone.
 */
export function Menu({
  open,
  onClose,
  page,
  label,
  anchorRef,
  point,
  ...placement
}: {
  open: boolean;
  onClose: () => void;
  page: MenuPage;
  /** Accessible name when the page has no title. */
  label: string;
  anchorRef?: React.RefObject<HTMLElement | null>;
  point?: { x: number; y: number };
} & PlaceOverlayOptions) {
  const maxHeight = placement.maxHeight ?? 380;
  return (
    <AnchoredOverlay
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      point={point}
      padded={false}
      minWidth={220}
      gap={point ? 2 : 4}
      {...placement}
      maxHeight={maxHeight}
      contentHeight={Math.min(maxHeight, page.entries.length * ROW_HEIGHT + (page.title ? 48 : 16))}
    >
      <MenuPanel page={page} label={label} onClose={onClose} />
    </AnchoredOverlay>
  );
}
