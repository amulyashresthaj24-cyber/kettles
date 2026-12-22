"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { useFocusTrap } from "@/lib/use-focus-trap";

type ModalVariant = "dialog" | "sheet" | "palette";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
  /**
   * "dialog" centres; "sheet" slides in from the right edge, full height;
   * "palette" sits in the upper third, where a search-first popup belongs.
   */
  variant?: ModalVariant;
  /** "top" keeps a form that grows from shifting its title as you type. */
  align?: "center" | "top";
  /** Focused on open. Without it the first focusable element wins. */
  initialFocusRef?: React.RefObject<HTMLElement>;
  /** Set while a destructive action is in flight, to block accidental dismissal. */
  dismissible?: boolean;
  /** Accessible name when the dialog draws its own header instead of `title`. */
  ariaLabel?: string;
}

/**
 * Open dialogs, counted so stacked ones (a confirm over a form) unlock page
 * scroll only when the last one closes.
 */
let openModalCount = 0;

function useBodyScrollLock(active: boolean) {
  React.useEffect(() => {
    if (!active) return;
    openModalCount += 1;
    if (openModalCount === 1) document.body.style.overflow = "hidden";
    return () => {
      openModalCount -= 1;
      if (openModalCount === 0) document.body.style.overflow = "";
    };
  }, [active]);
}

/**
 * The one dialog surface. Every popup — confirm, form, sheet — is built on
 * this, so they share the backdrop, radius, border, shadow, motion, Escape,
 * focus trap and scroll lock. Forms with their own header pass `ariaLabel`
 * and override padding/width through `className`.
 */

export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  variant = "dialog",
  align = "center",
  initialFocusRef,
  dismissible = true,
  ariaLabel,
}: ModalProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  // Kept mounted for one exit animation after `open` flips false. Without this
  // the panel vanished instantly — the modal-out keyframe existed but nothing
  // ever played it.
  const [exiting, setExiting] = React.useState(false);
  const [mounted, setMounted] = React.useState(open);

  React.useEffect(() => {
    if (open) {
      setMounted(true);
      setExiting(false);
      return;
    }
    if (!mounted) return;
    // The palette is a keyboard surface: it opens and closes with the key press.
    if (variant === "palette") {
      setMounted(false);
      return;
    }
    setExiting(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setExiting(false);
    }, 120); // --motion-fast, the exit animation length
    return () => window.clearTimeout(t);
  }, [open, mounted, variant]);

  const handleEscape = React.useCallback(() => {
    if (dismissible) onClose();
  }, [dismissible, onClose]);

  // Escape to close, Tab confined to the panel, focus restored to the trigger.
  useFocusTrap({
    active: open,
    containerRef: panelRef,
    onEscape: handleEscape,
    initialFocusRef,
  });

  // The page behind must not scroll under the backdrop.
  useBodyScrollLock(open);

  if (!mounted || typeof document === "undefined") return null;

  const isSheet = variant === "sheet";
  const isPalette = variant === "palette";

  // Rendered into <body>: a dialog opened from inside a transformed ancestor
  // (a draggable kanban card, a hover-lifted row) was positioned against that
  // ancestor instead of the window — squeezed into the card, no backdrop.
  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-modal flex",
        isSheet
          ? "justify-end sm:p-2"
          : isPalette
            ? "items-start justify-center px-lg pt-[14vh]"
            : align === "top"
              ? "items-start justify-center px-lg pb-lg pt-[max(1rem,12vh)]"
              : "items-center justify-center p-lg"
      )}
    >
      <div
        className={cn(
          "absolute inset-0",
          isSheet ? "overlay-scrim-light" : "overlay-scrim",
          !isPalette && (exiting ? "animate-fade-out" : "animate-scrim-in")
        )}
        onClick={() => {
          // With a menu open, the first click outside puts the menu away.
          if (!dismissible || document.querySelector("[data-anchored-overlay]")) return;
          onClose();
        }}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        data-closing={exiting ? "" : undefined}
        aria-label={ariaLabel ?? title}
        tabIndex={-1}
        // p-4, not the p-lg token: tailwind-merge does not know the token names, so
        // a caller's p-0 used to lose and every form had its padding twice.
        className={cn(
          "relative z-10 bg-surface-raised outline-none",
          isSheet
            ? "h-full w-full max-w-[420px] border-l border-border p-4 shadow-elevation-4 overflow-y-auto sm:rounded-xl sm:border"
            : // Scrolls inside itself on short windows rather than running off-screen.
              cn(
                "w-full max-w-md overflow-y-auto rounded-xl border border-border p-4 shadow-elevation-4",
                align === "top" ? "max-h-[calc(88dvh-1rem)]" : "max-h-[calc(100dvh-2rem)]"
              ),
          isSheet
            ? exiting
              ? "animate-sheet-out"
              : "animate-sheet-in"
            : !isPalette && (exiting ? "animate-modal-out" : "animate-modal-in"),
          className
        )}
      >
        {title && (
          <h3 className="mb-3 text-[17px] font-semibold tracking-[-0.01em] text-text-primary">
            {title}
          </h3>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}

/**
 * Dialog action row. Controls sit on the start, Cancel then the primary
 * action on the end. On a narrow window the actions wrap onto their own
 * row instead of crushing the controls.
 */
export function DialogFooter({
  start,
  children,
}: {
  start?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-sm border-t border-border-subtle px-4 py-3 sm:flex-row sm:items-center">
      {start ? <div className="flex min-w-0 flex-wrap items-center gap-sm">{start}</div> : null}
      <div className="flex flex-wrap items-center justify-end gap-sm sm:ml-auto">{children}</div>
    </div>
  );
}
