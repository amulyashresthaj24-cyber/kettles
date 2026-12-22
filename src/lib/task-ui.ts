import { create } from "zustand";
import type { TaskMenuPageId } from "./task-menu-pages";
import { rangeBetween } from "./task-view";

/**
 * Which task the user is pointing at, which are selected, and which overlay is
 * open for them. Screen state only: nothing here is saved, and task data stays
 * in `useApp`. One place, because the list, the board, the command palette and
 * the overlays in AppShell all act on the same rows.
 */

/** Long enough to see the check land before the row moves to Done. */
export const TASK_COMPLETE_MS = 180;

export interface TaskMenuRequest {
  ids: string[];
  /** Opens straight on a picker, e.g. "status" for S. */
  page?: TaskMenuPageId;
  point: { x: number; y: number };
}

interface TaskUiState {
  /** Ids in display order for whichever list is on screen. */
  order: string[];
  focusedId: string | null;
  selectedIds: string[];
  anchorId: string | null;
  detailId: string | null;
  editId: string | null;
  deleteIds: string[];
  menu: TaskMenuRequest | null;

  setOrder: (order: string[]) => void;
  focus: (id: string | null) => void;
  toggleSelected: (id: string) => void;
  extendTo: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  openEdit: (id: string) => void;
  closeEdit: () => void;
  requestDelete: (ids: string[]) => void;
  cancelDelete: () => void;
  openMenu: (menu: TaskMenuRequest) => void;
  closeMenu: () => void;
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

export const useTaskUi = create<TaskUiState>((set) => ({
  order: [],
  focusedId: null,
  selectedIds: [],
  anchorId: null,
  detailId: null,
  editId: null,
  deleteIds: [],
  menu: null,

  // Rows that left the screen (filtered, archived, deleted) leave the selection
  // too, so a bulk action never touches a task the user cannot see.
  setOrder: (order) =>
    set((s) => {
      const visible = new Set(order);
      const selectedIds = s.selectedIds.filter((id) => visible.has(id));
      return {
        order: sameIds(order, s.order) ? s.order : order,
        selectedIds: selectedIds.length === s.selectedIds.length ? s.selectedIds : selectedIds,
        focusedId: s.focusedId && visible.has(s.focusedId) ? s.focusedId : null,
        anchorId: s.anchorId && visible.has(s.anchorId) ? s.anchorId : null,
      };
    }),
  focus: (id) => set((s) => (s.focusedId === id ? s : { focusedId: id })),
  toggleSelected: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
      anchorId: id,
      focusedId: id,
    })),
  extendTo: (id) =>
    set((s) => {
      const anchor = s.anchorId ?? s.focusedId;
      return { selectedIds: rangeBetween(s.order, anchor, id), anchorId: anchor ?? id, focusedId: id };
    }),
  selectAll: () => set((s) => ({ selectedIds: [...s.order] })),
  clearSelection: () => set({ selectedIds: [], anchorId: null }),
  openDetail: (id) => set({ detailId: id, focusedId: id }),
  // With no list on screen nothing shows the cursor, so do not keep one.
  closeDetail: () =>
    set((s) => ({ detailId: null, focusedId: s.order.length > 0 ? s.focusedId : null })),
  openEdit: (id) => set({ editId: id, detailId: null }),
  closeEdit: () => set({ editId: null }),
  requestDelete: (deleteIds) => set({ deleteIds }),
  cancelDelete: () => set({ deleteIds: [] }),
  openMenu: (menu) => set({ menu }),
  closeMenu: () => set({ menu: null }),
}));

/** The selection if there is one, otherwise the row under the cursor. */
export function targetTaskIds(state = useTaskUi.getState()): string[] {
  if (state.selectedIds.length > 0) return state.selectedIds;
  return state.focusedId ? [state.focusedId] : [];
}
