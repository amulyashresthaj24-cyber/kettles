"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useShallow } from "zustand/react/shallow";
import { Archive, CalendarBlank, FolderOpen, Trash, X } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Menu } from "@/components/ui/menu";
import { useApp } from "@/lib/store-supabase";
import type { TaskMenuPageId } from "@/lib/task-menu-pages";
import { useTaskUi } from "@/lib/task-ui";
import { useTaskActions } from "@/lib/use-task-actions";
import { taskRowElement } from "@/lib/use-task-keys";
import { cn } from "@/lib/utils";
import { AddTaskModal } from "./AddTaskModal";
import { Kbd } from "./Kbd";
import { TaskDetailSidebar } from "./TaskDetailSidebar";
import { PriorityIcon, StatusIcon } from "./TaskGlyphs";
import { taskMenuPage } from "./task-menu";

/** Everything that opens over a task. Mounted once, in AppShell. */
export function TaskOverlays() {
  const pathname = usePathname();
  const tasks = useApp((s) => s.tasks);
  const projects = useApp((s) => s.projects);
  const actions = useTaskActions();
  // Not `focusedId`: that changes on every row the pointer crosses.
  const ui = useTaskUi(
    useShallow((s) => ({
      order: s.order,
      detailId: s.detailId,
      editId: s.editId,
      deleteIds: s.deleteIds,
      menu: s.menu,
      openDetail: s.openDetail,
      closeDetail: s.closeDetail,
      openEdit: s.openEdit,
      closeEdit: s.closeEdit,
      cancelDelete: s.cancelDelete,
      closeMenu: s.closeMenu,
      clearSelection: s.clearSelection,
    }))
  );
  const [deleting, setDeleting] = useState(false);

  // Leaving the page puts down whatever was open on it.
  useEffect(() => {
    const state = useTaskUi.getState();
    state.closeDetail();
    state.closeMenu();
    state.clearSelection();
    state.focus(null);
  }, [pathname]);

  // Closing returns focus to the row that opened the panel. After stepping with
  // J and K the right place is the task last shown. Runs after the panel's own
  // cleanup, because child effects go first.
  const lastDetailId = useRef<string | null>(null);
  useEffect(() => {
    if (!ui.detailId && lastDetailId.current) taskRowElement(lastDetailId.current)?.focus({ preventScroll: true });
    lastDetailId.current = ui.detailId;
  }, [ui.detailId]);

  const menuTasks = useMemo(
    () => (ui.menu ? tasks.filter((t) => ui.menu!.ids.includes(t.id)) : []),
    [ui.menu, tasks]
  );
  const deleteTasks = tasks.filter((t) => ui.deleteIds.includes(t.id));
  const editing = ui.editId ? tasks.find((t) => t.id === ui.editId) : undefined;
  const many = ui.deleteIds.length > 1;

  return (
    <>
      <TaskDetailSidebar
        taskId={ui.detailId}
        onClose={ui.closeDetail}
        onEditTask={(task) => ui.openEdit(task.id)}
        order={ui.order}
        onStep={ui.openDetail}
      />
      <AddTaskModal open={!!editing} editingTask={editing ?? null} onClose={ui.closeEdit} />
      <SelectionBar />
      {ui.menu && menuTasks.length > 0 && (
        <Menu
          key={`${ui.menu.ids.join()}-${ui.menu.page ?? "all"}-${ui.menu.point.x}-${ui.menu.point.y}`}
          open
          onClose={ui.closeMenu}
          point={ui.menu.point}
          minWidth={ui.menu.page ? 220 : 264}
          label={menuTasks.length === 1 ? `Actions for ${menuTasks[0].title}` : `Actions for ${menuTasks.length} tasks`}
          page={taskMenuPage(menuTasks, projects, actions, ui.menu.page)}
        />
      )}
      <ConfirmDialog
        open={ui.deleteIds.length > 0}
        title={many ? `Delete ${ui.deleteIds.length} tasks?` : "Delete task?"}
        description={
          many
            ? "They will be permanently deleted. This can't be undone. Archive them instead to keep them out of sight."
            : `"${deleteTasks[0]?.title ?? "This task"}" will be permanently deleted. This can't be undone. Archive it instead to keep it out of sight.`
        }
        pending={deleting}
        onClose={ui.cancelDelete}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await actions.remove(ui.deleteIds);
            ui.clearSelection();
          } finally {
            setDeleting(false);
            ui.cancelDelete();
          }
        }}
      />
    </>
  );
}

/** Appears with the first selected row, and says which keys do the same thing. */
function SelectionBar() {
  const selectedIds = useTaskUi((s) => s.selectedIds);
  const clearSelection = useTaskUi((s) => s.clearSelection);
  const actions = useTaskActions();
  if (selectedIds.length === 0) return null;

  const pick = (page: TaskMenuPageId) => (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    useTaskUi.getState().openMenu({ ids: selectedIds, page, point: { x: rect.left, y: rect.top - 6 } });
  };
  const button =
    "flex h-8 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-text-secondary transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring max-md:h-11 max-md:w-11 max-md:justify-center max-md:px-0";

  return (
    <div
      role="toolbar"
      aria-label={`${selectedIds.length} selected`}
      className="fixed bottom-6 left-1/2 z-overlay flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-0.5 rounded-md border border-border bg-surface-raised p-1 shadow-elevation-4 max-md:bottom-[calc(5rem+env(safe-area-inset-bottom))]"
    >
      <span className="whitespace-nowrap px-2.5 text-[13px] font-medium tabular-nums text-text-primary" aria-live="polite">
        {selectedIds.length} selected
      </span>
      <span className="mx-1 h-5 w-px bg-border" aria-hidden />
      <button type="button" className={button} onClick={pick("status")} aria-label="Change status">
        <StatusIcon status="doing" size={14} />
        <span className="max-md:hidden">Status</span>
        <Kbd keys={["S"]} className="max-lg:hidden" />
      </button>
      <button type="button" className={button} onClick={pick("priority")} aria-label="Change priority">
        <PriorityIcon urgency="high" size={14} />
        <span className="max-md:hidden">Priority</span>
        <Kbd keys={["P"]} className="max-lg:hidden" />
      </button>
      <button type="button" className={button} onClick={pick("project")} aria-label="Move to project">
        <FolderOpen size={14} aria-hidden />
        <span className="max-md:hidden">Project</span>
      </button>
      <button type="button" className={button} onClick={pick("due")} aria-label="Set due date">
        <CalendarBlank size={14} aria-hidden />
        <span className="max-md:hidden">Due</span>
      </button>
      <button
        type="button"
        className={button}
        aria-label="Archive"
        onClick={() => {
          clearSelection();
          void actions.archive(selectedIds);
        }}
      >
        <Archive size={14} aria-hidden />
      </button>
      <button
        type="button"
        className={cn(button, "hover:text-error")}
        aria-label="Delete"
        onClick={() => useTaskUi.getState().requestDelete(selectedIds)}
      >
        <Trash size={14} aria-hidden />
      </button>
      <span className="mx-1 h-5 w-px bg-border" aria-hidden />
      <button type="button" className={button} onClick={clearSelection} aria-label="Clear selection">
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}
