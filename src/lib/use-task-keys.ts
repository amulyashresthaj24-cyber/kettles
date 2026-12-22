"use client";

import { useEffect, useRef } from "react";
import { isOverlayOpen, isPlainKey, isTypingTarget } from "./key-events";
import type { TaskMenuPageId } from "./task-menu-pages";
import { targetTaskIds, useTaskUi } from "./task-ui";
import { moveFocus, type FocusDirection } from "./task-view";
import { useTaskActions } from "./use-task-actions";

const MOVES: Record<string, FocusDirection> = {
  j: "down",
  ArrowDown: "down",
  k: "up",
  ArrowUp: "up",
  h: "left",
  ArrowLeft: "left",
  l: "right",
  ArrowRight: "right",
};

export function taskRowElement(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-task-row="${CSS.escape(id)}"]`);
}

/** Where a menu opened from the keyboard belongs: just under the row's title. */
export function menuPointFor(id: string): { x: number; y: number } {
  const rect = taskRowElement(id)?.getBoundingClientRect();
  if (!rect) return { x: window.innerWidth / 2 - 110, y: window.innerHeight / 3 };
  return { x: rect.left + 40, y: Math.min(rect.top + 36, rect.bottom) };
}

/**
 * Keyboard for whichever task list or board is mounted. `columns` holds ids in
 * display order, one array per board column.
 */
export function useTaskKeys(columns: string[][]) {
  const actions = useTaskActions();
  const setOrder = useTaskUi((s) => s.setOrder);
  const latest = useRef({ columns, actions });
  latest.current = { columns, actions };

  const orderKey = columns.map((column) => column.join(" ")).join("|");
  useEffect(() => {
    setOrder(latest.current.columns.flat());
  }, [orderKey, setOrder]);
  useEffect(() => () => setOrder([]), [setOrder]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target) || isOverlayOpen()) return;
      const ui = useTaskUi.getState();
      const { columns: cols, actions: act } = latest.current;
      const mod = event.ctrlKey || event.metaKey;

      if (mod && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a") {
        if (cols.some((column) => column.length > 0)) {
          event.preventDefault();
          ui.selectAll();
        }
        return;
      }
      if (!isPlainKey(event)) return;

      // Enter and Space on a button inside or outside a row belong to the button.
      const control = event.target instanceof Element ? event.target.closest("button, a, [role=tab]") : null;
      // By Shift, not by the letter's case, so Caps Lock does not swap P and Shift+P.
      const key =
        event.key.length !== 1 ? event.key : event.shiftKey ? event.key.toUpperCase() : event.key.toLowerCase();

      const direction = MOVES[key] ?? (event.shiftKey ? MOVES[event.key.toLowerCase()] : undefined);
      if (direction) {
        if (cols.length < 2 && (direction === "left" || direction === "right")) return;
        const next = moveFocus(cols, ui.focusedId, direction);
        if (!next) return;
        event.preventDefault();
        if (event.shiftKey) ui.extendTo(next);
        else ui.focus(next);
        const row = taskRowElement(next);
        row?.focus({ preventScroll: true });
        row?.scrollIntoView({ block: "nearest" });
        return;
      }

      if (key === "Escape") {
        if (ui.selectedIds.length > 0) ui.clearSelection();
        else ui.focus(null);
        return;
      }

      const ids = targetTaskIds(ui);
      if (ids.length === 0) return;
      const anchor = ui.focusedId && ids.includes(ui.focusedId) ? ui.focusedId : ids[ids.length - 1];
      const menu = (page?: TaskMenuPageId) => ui.openMenu({ ids, page, point: menuPointFor(anchor) });

      if (key === "Enter" || key === " ") {
        if (control || !ui.focusedId) return;
        event.preventDefault();
        ui.openDetail(ui.focusedId);
        return;
      }

      const commands: Record<string, () => void> = {
        x: () => ui.focusedId && ui.toggleSelected(ui.focusedId),
        s: () => menu("status"),
        p: () => menu("priority"),
        P: () => menu("project"),
        D: () => menu("due"),
        ".": () => menu(),
        ContextMenu: () => menu(),
        t: () => void act.startTimer(anchor),
        e: () => ui.openEdit(anchor),
        "#": () => {
          ui.clearSelection();
          void act.archive(ids);
        },
        Delete: () => ui.requestDelete(ids),
      };
      const command = Object.prototype.hasOwnProperty.call(commands, key) ? commands[key] : undefined;
      if (!command) return;
      event.preventDefault();
      command();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
