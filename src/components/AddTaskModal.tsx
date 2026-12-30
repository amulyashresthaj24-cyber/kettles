"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useApp } from "@/lib/store-supabase";
import type { Task, TaskStatus, Urgency } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { X, Folder, Clock } from "@/components/ui/icon";
import { useNotification } from "@/components/ui/notification";
import { useTaskUi } from "@/lib/task-ui";
import { PRIORITY_LABELS, PRIORITY_ORDER } from "@/lib/task-view";
import { cn } from "@/lib/utils";
import { PriorityIcon } from "./TaskGlyphs";
import { DatePicker } from "./DatePicker";
import { toLocalDateString } from "@/lib/billed";
import { ProjectMark } from "./ProjectMark";
import { isProjectArchived, projectIdForNewTask, projectsForNewWork } from "@/lib/projects-list";
import { parseEstimateMinutes } from "@/lib/task-estimate";
import { DialogFooter, Modal } from "@/components/ui/modal";
import { PillSelect } from "@/components/ui/pill-select";

const URGENCY_OPTIONS = PRIORITY_ORDER.map((value) => ({
  label: PRIORITY_LABELS[value],
  value,
  leading: <PriorityIcon urgency={value} size={14} />,
}));

/**
 * Text left behind when a new task is closed without saving. Escape is one
 * keypress, so it must not cost a written description. Lives until reload.
 */
let unsavedDraft: { title: string; description: string } | null = null;

type LegacyDateRange = string | { dueDate?: string | number; startDate?: string | number } | null | undefined;

/** A stored due day: keep YYYY-MM-DD, otherwise take the local calendar day. */
function legacyDueDay(value: string | number): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toLocalDateString(date);
}

export function AddTaskModal({
  open,
  onClose,
  defaultStatus = "todo",
  defaultProjectId,
  editingTask,
  defaultDateRange,
}: {
  open: boolean;
  onClose: () => void;
  defaultStatus?: TaskStatus;
  defaultProjectId?: string;
  editingTask?: Task | null;
  defaultDateRange?: string;
}) {
  const projects = useApp((s) => s.projects);
  const addTask = useApp((s) => s.addTask);
  const updateTask = useApp((s) => s.updateTask);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState(defaultProjectId ?? "");
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [estimate, setEstimate] = useState("");
  const [dateRange, setDateRange] = useState("");
  const [createMore, setCreateMore] = useState(false);
  const [restored, setRestored] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const { notify } = useNotification();

  useEffect(() => {
    if (open) {
      setError(null);
      if (editingTask) {
        setRestored(false);
        setTitle(editingTask.title || "");
        setDescription(editingTask.description || "");
        setProjectId(editingTask.projectId || "");
        setUrgency(editingTask.urgency || "normal");
        setEstimate(editingTask.estimateMinutes?.toString() || "");
        // Safely normalize dateRange: object legacy data -> string, string stays string
        const rawDate = editingTask.dateRange as LegacyDateRange;
        if (rawDate && typeof rawDate === "object") {
          if (rawDate.dueDate) {
            setDateRange(legacyDueDay(rawDate.dueDate));
          } else if (rawDate.startDate) {
            setDateRange(legacyDueDay(rawDate.startDate));
          } else {
            setDateRange("");
          }
        } else {
          setDateRange(typeof rawDate === "string" ? rawDate : "");
        }
      } else {
        setTitle(unsavedDraft?.title ?? "");
        setDescription(unsavedDraft?.description ?? "");
        setRestored(unsavedDraft !== null);
        setProjectId(projectIdForNewTask(projects, defaultProjectId));
        setUrgency("normal");
        setEstimate("");
        setDateRange(defaultDateRange ?? "");
      }
    }
    // Keyed on the id: the row is replaced whenever it syncs, and refilling the
    // form then would throw away what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultProjectId, editingTask?.id, defaultDateRange]);

  const close = useCallback(() => {
    if (!editingTask) {
      unsavedDraft = title.trim() || description.trim() ? { title, description } : null;
    }
    onClose();
  }, [editingTask, title, description, onClose]);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);

  const handleSubmit = useCallback(async () => {
    if (!title.trim() || submitting.current) return;
    submitting.current = true;
    setIsSubmitting(true);
    setError(null);

    try {
      const selected = projects.find((project) => project.id === projectId);
      if (!editingTask && selected && isProjectArchived(selected)) {
        setError("That project is archived.");
        return;
      }
      const parsedEstimate = parseEstimateMinutes(estimate);
      if (!parsedEstimate.ok) {
        setError(parsedEstimate.error);
        return;
      }
      if (editingTask) {
        await updateTask(editingTask.id, {
          title: title.trim(),
          projectId: projectId || null,
          urgency,
          // Empty values, not undefined: undefined drops out of the JSON and the
          // server keeps the old one, so clearing a field used to undo itself.
          estimateMinutes: parsedEstimate.value ?? 0,
          description: description.trim(),
          dateRange: dateRange.trim(),
        });
        onClose();
      } else {
        const created = await addTask({
          title: title.trim(),
          projectId: projectId || null,
          urgency,
          status: defaultStatus,
          estimateMinutes: parsedEstimate.value ?? undefined,
          description: description.trim() || undefined,
          dateRange: typeof dateRange === "string" ? dateRange.trim() || undefined : undefined,
        });
        unsavedDraft = null;
        setRestored(false);
        notify({
          tone: "success",
          title: "Task created",
          description: created.title,
          action: { label: "Open", onClick: () => useTaskUi.getState().openDetail(created.id) },
        });
        if (createMore) {
          // Project, priority and date stay: the next one is usually alike.
          setTitle("");
          setDescription("");
          titleRef.current?.focus();
        } else {
          onClose();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task");
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }, [title, description, projectId, urgency, estimate, dateRange, editingTask, addTask, updateTask, onClose, defaultStatus, createMore, notify, projects]);

  // Escape, the focus trap and scroll lock come from Modal; this only adds
  // the Cmd/Ctrl+Enter submit shortcut.

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleSubmit]);

  const projectOptions = [
    { label: "No project", value: "" },
    ...projectsForNewWork(projects, projectId).map((p) => ({
      label: p.name,
      value: p.id,
      leading: <ProjectMark project={p} size={14} />,
    })),
  ];
  const selectedProject = projects.find((p) => p.id === projectId);


  return (
    <Modal
      open={open}
      onClose={close}
      align="top"
      initialFocusRef={titleRef}
      ariaLabel={editingTask ? "Edit task" : "New task"}
      className="flex max-w-[620px] flex-col p-0"
    >

        {/* Breadcrumb header */}
        <div className="flex items-center justify-between px-4 pt-3">
          <div className="flex items-center gap-sm text-[13px] text-text-muted">
            {selectedProject ? <ProjectMark project={selectedProject} size={14} /> : <Folder size={13} />}
            <span>
              {selectedProject?.name ?? "No project"}
            </span>
            <span className="text-text-faint">›</span>
            <span className="text-text-secondary font-medium">
              {editingTask ? "Edit task" : "New task"}
            </span>
          </div>
          <button
            type="button"
            onClick={close}
            className="flex h-7 w-7 items-center justify-center rounded-control text-text-muted transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring max-md:h-11 max-md:w-11"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-1.5 px-4 pb-2 pt-2">
          {error && (
            <div role="alert" className="rounded-control bg-error-subtle px-3 py-2 text-[13px] text-error">
              {error}
            </div>
          )}
          {restored && (
            <p className="flex items-center gap-2 text-[12px] text-text-muted">
              Your unsaved task is back.
              <button
                type="button"
                onClick={() => {
                  unsavedDraft = null;
                  setTitle("");
                  setDescription("");
                  setRestored(false);
                  titleRef.current?.focus();
                }}
                className="rounded-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-ring"
              >
                Start fresh
              </button>
            </p>
          )}
          <input
            ref={titleRef}
            aria-label="Task title"
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void handleSubmit();
            }}
            className="w-full bg-transparent border-none outline-none text-[20px] font-semibold text-text-primary placeholder:text-text-faint leading-snug"
            placeholder="Task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            rows={4}
            aria-label="Description"
            className="w-full resize-none bg-transparent border-none outline-none text-[14px] text-text-secondary placeholder:text-text-muted leading-relaxed"
            placeholder="Add description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3">
            <PillSelect
              value={urgency}
              onChange={setUrgency}
              options={URGENCY_OPTIONS}
              label="Priority"
            />

            {/* Project */}
            <PillSelect
              value={projectId}
              onChange={setProjectId}
              options={projectOptions}
              icon={<Folder size={12} />}
              label="Project"
            />

            {/* Estimate pill */}
            <label className="flex h-7 cursor-text items-center gap-1.5 rounded-full border border-border-subtle px-2 text-[12px] font-medium text-text-secondary transition-colors duration-fast focus-within:bg-surface-mid hover:bg-surface-mid max-md:h-9">
              <Clock size={12} className="text-text-muted shrink-0" />
              <input
                type="number"
                min="0"
                placeholder="Estimate"
                aria-label="Estimate in minutes"
                className="bg-transparent border-none outline-none w-[52px] text-[12px] text-text-secondary placeholder:text-text-muted"
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
              />
              <span className="text-text-muted">min</span>
            </label>

            {/* Date picker */}
            <DatePicker value={dateRange} onChange={setDateRange} />
        </div>

        <DialogFooter>
            {editingTask ? (
              <Button type="button" variant="ghost" size="sm" onClick={close}>
                Cancel
              </Button>
            ) : (
              <button
                type="button"
                role="switch"
                aria-checked={createMore}
                onClick={() => setCreateMore((on) => !on)}
                className="flex h-8 items-center gap-2 rounded-control px-2 text-[12px] font-medium text-text-muted transition-colors duration-fast hover:text-text-primary focus-ring max-md:h-11"
              >
                <span
                  className={cn(
                    "flex h-4 w-7 items-center rounded-full border p-px transition-colors duration-fast",
                    createMore ? "border-accent bg-accent" : "border-border bg-surface-mid"
                  )}
                  aria-hidden
                >
                  <span
                    className={cn(
                      "h-3 w-3 rounded-full transition-transform duration-fast",
                      createMore ? "translate-x-3 bg-[var(--on-accent)]" : "bg-text-muted"
                    )}
                  />
                </span>
                Create more
              </button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSubmit}
              disabled={!title.trim()}
              loading={isSubmitting}
            >
              {isSubmitting ? "Saving..." : editingTask ? "Save changes" : "Create task"}
            </Button>
        </DialogFooter>
    </Modal>
  );
}
