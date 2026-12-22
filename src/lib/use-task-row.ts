"use client";

import type { MouseEvent as ReactMouseEvent } from "react";
import { useTaskUi } from "./task-ui";

/**
 * Pointer and focus behaviour shared by list rows and board cards. Each row
 * subscribes to its own booleans, so moving the cursor repaints two rows
 * rather than the list.
 */
export function useTaskRow(id: string) {
  const focused = useTaskUi((s) => s.focusedId === id);
  const selected = useTaskUi((s) => s.selectedIds.includes(id));
  const selecting = useTaskUi((s) => s.selectedIds.length > 0);
  // One tab stop for the whole list; the arrow keys do the rest.
  const tabbable = useTaskUi((s) => (s.focusedId ? s.focusedId === id : s.order[0] === id));

  const openMenuAt = (point: { x: number; y: number }) => {
    const ui = useTaskUi.getState();
    // Right-clicking outside the selection acts on that row alone.
    const ids = ui.selectedIds.includes(id) ? ui.selectedIds : [id];
    if (ids.length === 1 && ui.selectedIds.length > 0 && !ui.selectedIds.includes(id)) ui.clearSelection();
    ui.focus(id);
    ui.openMenu({ ids, point });
  };

  return {
    focused,
    selected,
    selecting,
    openMenuAt,
    rowProps: {
      "data-task-row": id,
      "data-focused": focused ? "" : undefined,
      "data-selected": selected ? "" : undefined,
      tabIndex: tabbable ? 0 : -1,
      onFocus: () => useTaskUi.getState().focus(id),
      // Move, not enter, so rows scrolled under a still pointer keep the
      // keyboard cursor where it is.
      onMouseMove: () => {
        if (useTaskUi.getState().focusedId === id) return;
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.matches("[data-task-row]")) active.blur();
        useTaskUi.getState().focus(id);
      },
      onClick: (event: ReactMouseEvent) => {
        const ui = useTaskUi.getState();
        if (event.shiftKey) {
          event.preventDefault();
          window.getSelection()?.removeAllRanges();
          ui.extendTo(id);
        } else if (event.ctrlKey || event.metaKey) {
          ui.toggleSelected(id);
        } else {
          ui.openDetail(id);
        }
      },
      onContextMenu: (event: ReactMouseEvent) => {
        event.preventDefault();
        openMenuAt({ x: event.clientX, y: event.clientY });
      },
    },
  };
}
