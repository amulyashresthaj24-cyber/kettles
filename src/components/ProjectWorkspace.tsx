"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Archive,
  ArrowClockwise,
  CaretLeft,
  DotsThreeVertical,
  Lock,
  LockOpen,
  PencilSimple,
  Plus,
  Tag,
  Trash,
} from "@/components/ui/icon";
import type { Client, Project, ProjectStatus, Session, Task, TaskStatus } from "@/lib/types";
import { useShallow } from "zustand/react/shallow";
import { useApp } from "@/lib/store-supabase";
import { budgetBarClass, lifetimeBudgetHealth } from "@/lib/budget";
import { earningsCents, formatHourlyRate, parseRateInput, resolveHourlyRate } from "@/lib/rates";
import { ProjectMark } from "@/components/ProjectMark";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AddTaskModal } from "@/components/AddTaskModal";
import { EditProjectModal } from "@/components/EditProjectModal";
import { TaskList } from "@/components/TaskList";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Menu } from "@/components/ui/menu";
import { useNotification } from "@/components/ui/notification";
import { cn } from "@/lib/utils";
import { formatCurrency, formatDuration } from "@/lib/format";
import { BilledThroughSection } from "@/components/BilledThroughSection";
import { summarizeProjectBilled } from "@/lib/billed";
import { isProjectArchived } from "@/lib/projects-list";
import { panelClass, ui } from "@/components/ui/system";
import { Stat } from "@/components/ui/panel";

const KanbanBoard = dynamic(
  () => import("@/components/KanbanBoard").then((mod) => mod.KanbanBoard),
  { ssr: false }
);

type TabId = "overview" | "tasks" | "board" | "settings";

interface ProjectWorkspaceProps {
  project: Project;
  tasks: Task[];
  onBack: () => void;
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  archived: "Archived",
};

const STATUS_BADGE_VARIANT: Record<ProjectStatus, "success" | "warning" | "accent" | "raised"> = {
  active: "success",
  paused: "warning",
  completed: "accent",
  archived: "raised",
};

export function ProjectWorkspace({ project, tasks, onBack }: ProjectWorkspaceProps) {
  const { updateProject, clients, archiveProject, restoreProject, deleteProject } = useApp(
    useShallow((s) => ({
      updateProject: s.updateProject,
      clients: s.clients,
      archiveProject: s.archiveProject,
      restoreProject: s.restoreProject,
      deleteProject: s.deleteProject,
    }))
  );
  const { notify } = useNotification();
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [addTaskStatus, setAddTaskStatus] = useState<TaskStatus>("todo");
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const menuAnchorRef = useRef<HTMLButtonElement>(null);

  const projectTasks = useMemo(() => tasks.filter((t) => !t.archived && !t.deletedAt), [tasks]);
  const client = useMemo(
    () => clients.find((c) => !!project.clientId && c.id === project.clientId),
    [clients, project.clientId]
  );
  const isPrivate = !project.tags?.includes("public");
  const status = project.status ?? "active";
  const archived = isProjectArchived(project);

  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    overview: null,
    tasks: null,
    board: null,
    settings: null,
  });
  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  useEffect(() => {
    const updateIndicator = () => {
      const activeEl = tabRefs.current[activeTab];
      if (activeEl) {
        setIndicatorStyle({
          left: activeEl.offsetLeft,
          width: activeEl.clientWidth,
        });
      }
    };

    updateIndicator();
    const handleResize = () => {
      requestAnimationFrame(updateIndicator);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [activeTab]);

  const openAddTask = (nextStatus: TaskStatus = "todo") => {
    setAddTaskStatus(nextStatus);
    setAddTaskOpen(true);
  };

  const handlePrivacyChange = async (nextPrivate: boolean) => {
    const currentTags = project.tags ?? [];
    const nextTags = nextPrivate
      ? currentTags.filter((tag) => tag !== "public")
      : Array.from(new Set([...currentTags, "public"]));
    try {
      await updateProject(project.id, { tags: nextTags });
    } catch (err) {
      notify({
        title: "Couldn't change visibility",
        description: err instanceof Error ? err.message : `"${project.name}" is unchanged.`,
        tone: "error",
      });
    }
  };

  const handleArchiveToggle = async () => {
    try {
      if (archived) {
        await restoreProject(project.id);
        notify({ title: "Project restored", description: `"${project.name}"`, tone: "success" });
      } else {
        await archiveProject(project.id);
        notify({ title: "Project archived", description: `"${project.name}"`, tone: "success" });
      }
    } catch (err) {
      notify({
        title: archived ? "Couldn't restore project" : "Couldn't archive project",
        description: err instanceof Error ? err.message : `"${project.name}" is unchanged.`,
        tone: "error",
      });
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "tasks", label: "Tasks" },
    { id: "board", label: "Board" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="no-shell-padding flex h-full flex-col overflow-hidden bg-base">
      <header className="page-pad-x flex flex-wrap items-center justify-between gap-sm border-b border-border-subtle bg-base py-sm">
        <div className="flex min-w-0 items-center gap-sm">
          <button
            onClick={onBack}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring"
            aria-label="Back to projects"
          >
            <CaretLeft size={18} />
          </button>

          <div className="flex min-w-0 items-center gap-md">
            <ProjectMark project={project} size={20} />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-sm">
                <h1 className="truncate text-[15px] font-semibold text-text-primary">{project.name}</h1>
                <Badge variant={STATUS_BADGE_VARIANT[status]}>{STATUS_LABELS[status]}</Badge>
              </div>
              <p className="truncate text-xs text-text-muted">
                {client?.name ?? "No client"}
                {" · "}
                {project.billable ? "Billable" : "Internal"}
              </p>
            </div>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-sm">
          <Button variant="secondary" size="sm" onClick={() => setEditProjectOpen(true)}>
            <PencilSimple size={14} />
            Edit
          </Button>
          <button
            ref={menuAnchorRef}
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring"
            aria-label="Project actions"
            aria-expanded={menuOpen}
          >
            <DotsThreeVertical size={16} />
          </button>
          <Menu
            open={menuOpen}
            anchorRef={menuAnchorRef}
            onClose={() => setMenuOpen(false)}
            label="Project actions"
            minWidth={180}
            page={{
              entries: [
                {
                  id: "archive",
                  label: archived ? "Restore" : "Archive",
                  icon: archived ? <ArrowClockwise size={14} aria-hidden /> : <Archive size={14} aria-hidden />,
                  onSelect: () => void handleArchiveToggle(),
                },
                {
                  id: "delete",
                  label: "Delete...",
                  icon: <Trash size={14} aria-hidden />,
                  danger: true,
                  separated: true,
                  onSelect: () => setDeleteOpen(true),
                },
              ],
            }}
          />
        </div>
      </header>

      <nav
        className="page-pad-x relative flex items-center gap-lg overflow-x-auto border-b border-border-subtle bg-base md:gap-2xl"
        aria-label="Project sections"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "shrink-0 whitespace-nowrap px-0 py-md text-sm font-medium transition-colors duration-fast focus-ring",
              activeTab === tab.id ? "text-text-primary" : "text-text-secondary hover:text-text-primary"
            )}
          >
            {tab.label}
          </button>
        ))}
        <span
          className="absolute bottom-0 h-0.5 bg-accent transition-[left,width] duration-slow ease-out"
          style={{
            left: `${indicatorStyle.left}px`,
            width: `${indicatorStyle.width}px`,
          }}
        />
      </nav>

      <main className="flex-1 overflow-hidden bg-base">
        {activeTab === "overview" && (
          <ProjectOverview
            project={project}
            client={client}
            tasks={projectTasks}
            onAddTask={() => openAddTask()}
            onOpenTasks={() => setActiveTab("tasks")}
            onUpdateProject={updateProject}
          />
        )}
        {activeTab === "tasks" && (
          <div className="page-pad h-full overflow-y-auto">
            <div className="mb-lg flex flex-wrap items-center justify-between gap-sm">
              <h2 className="text-lg font-semibold text-text-primary">Tasks ({projectTasks.length})</h2>
              <Button size="sm" className="ml-auto" onClick={() => openAddTask()}>
                <Plus size={14} />
                Add Task
              </Button>
            </div>
            <TaskList
              tasks={projectTasks}
              onAddTask={openAddTask}
            />
          </div>
        )}
        {activeTab === "board" && (
          <div className="page-pad h-full overflow-y-auto">
            <div className="mb-lg flex flex-wrap items-center justify-between gap-sm">
              <h2 className="text-lg font-semibold text-text-primary">Board ({projectTasks.length})</h2>
              <Button size="sm" className="ml-auto" onClick={() => openAddTask()}>
                <Plus size={14} />
                Add Task
              </Button>
            </div>
            <KanbanBoard
              tasks={projectTasks}
              onAddTask={openAddTask}
            />
          </div>
        )}
        {activeTab === "settings" && (
          <ProjectSettings
            project={project}
            client={client}
            isPrivate={isPrivate}
            onEditProject={() => setEditProjectOpen(true)}
            onPrivacyChange={handlePrivacyChange}
            onUpdateProject={updateProject}
          />
        )}
      </main>

      <AddTaskModal
        open={addTaskOpen}
        onClose={() => setAddTaskOpen(false)}
        defaultProjectId={project.id}
        defaultStatus={addTaskStatus}
      />
      <EditProjectModal open={editProjectOpen} onClose={() => setEditProjectOpen(false)} project={project} />
      <ConfirmDialog
        open={deleteOpen}
        title="Delete project?"
        description={`"${project.name}" and all of its tasks will be deleted. Time already logged is kept but no longer linked to a project. This can't be undone.`}
        pending={isDeleting}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          setIsDeleting(true);
          try {
            await deleteProject(project.id);
            onBack();
          } catch (err) {
            notify({
              title: "Couldn't delete project",
              description: err instanceof Error ? err.message : `"${project.name}" is still here.`,
              tone: "error",
            });
            setDeleteOpen(false);
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </div>
  );
}

function ProjectOverview({
  project,
  client,
  tasks,
  onAddTask,
  onOpenTasks,
  onUpdateProject,
}: {
  project: Project;
  client?: Client;
  tasks: Task[];
  onAddTask: () => void;
  onOpenTasks: () => void;
  onUpdateProject: (id: string, patch: Partial<Omit<Project, "id">>) => Promise<void>;
}) {
  const sessions = useApp((s) => s.sessions);
  const confirmedSessions = useMemo(
    () =>
      sessions.filter(
        (session) => session.projectId === project.id && session.isDraft !== true && (session.state ?? "confirmed") === "confirmed"
      ),
    [sessions, project.id]
  );
  const summary = summarizeProjectBilled(confirmedSessions, project, client);
  const trackedSeconds = summary.billedSeconds + summary.unbilledSeconds;
  const billableSeconds = summary.billedBillableSeconds + summary.unbilledBillableSeconds;
  const earnedCents = summary.billedEarningsCents + summary.unbilledEarningsCents;
  const rate = resolveHourlyRate(project, client);
  const budgetHealth =
    project.budget && project.budget > 0
      ? lifetimeBudgetHealth({
          budgetDollars: project.budget,
          earnedCents,
          dollarsPerHour: rate.dollarsPerHour,
        })
      : null;
  const doneCount = tasks.filter((task) => task.status === "done").length;
  const openTasks = tasks
    .filter((task) => task.status !== "done")
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    .slice(0, 6);

  return (
    <div className="h-full overflow-y-auto">
      <div className="page-pad flex flex-col gap-lg">
        {project.description && (
          <p className="max-w-3xl text-[14px] leading-relaxed text-text-secondary">{project.description}</p>
        )}

        <div className="grid gap-md sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            layout="label-first"
            label="Tracked"
            value={trackedSeconds > 0 ? formatDuration(trackedSeconds) : "0m"}
            hint={`${confirmedSessions.length} confirmed ${confirmedSessions.length === 1 ? "session" : "sessions"}`}
          />
          <Stat
            layout="label-first"
            label="Billable"
            value={billableSeconds > 0 ? formatDuration(billableSeconds) : "0m"}
            hint={project.billable ? "Billable time on this project" : "Internal project"}
          />
          <Stat
            layout="label-first"
            label="Unbilled"
            value={
              summary.unbilledEarningsCents > 0
                ? formatCurrency(summary.unbilledEarningsCents)
                : summary.unbilledBillableSeconds > 0
                  ? formatDuration(summary.unbilledBillableSeconds)
                  : "—"
            }
            hint={
              summary.unbilledBillableSeconds > 0
                ? `${formatDuration(summary.unbilledBillableSeconds)} ready to invoice`
                : "Nothing waiting to invoice"
            }
          />
          <Stat
            layout="label-first"
            label="Earned"
            value={rate.dollarsPerHour > 0 ? formatCurrency(earnedCents) : "No rate"}
            hint={
              rate.dollarsPerHour > 0
                ? formatHourlyRate(rate.dollarsPerHour)
                : "Set a rate in Settings"
            }
          />
        </div>

        {budgetHealth && (
          <section className={panelClass({ padding: "lg", className: "flex flex-col gap-md" })}>
            <div className="flex flex-wrap items-end justify-between gap-md">
              <div>
                <p className={ui.eyebrow}>Budget</p>
                <p className="mt-1 text-[15px] font-semibold text-text-primary">
                  {formatCurrency(Math.round(budgetHealth.spentDollars * 100))} of{" "}
                  {formatCurrency(Math.round(budgetHealth.budgetDollars * 100))}
                </p>
              </div>
              <p className="text-[13px] tabular-nums text-text-secondary">
                {budgetHealth.remainingDollars < 0
                  ? `${formatCurrency(Math.round(Math.abs(budgetHealth.remainingDollars) * 100))} over`
                  : `${formatCurrency(Math.round(budgetHealth.remainingDollars * 100))} left`}
                {" · "}
                {Math.round(budgetHealth.usedPct)}%
              </p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-mid">
              <div
                className={cn("h-full rounded-full", budgetBarClass(budgetHealth.status))}
                style={{ width: `${Math.min(100, budgetHealth.usedPct)}%` }}
              />
            </div>
          </section>
        )}

        <section className={panelClass({ padding: "lg" })}>
          <h2 className="mb-lg text-sm font-semibold text-text-primary">Billing</h2>
          <BilledThroughSection
            project={project}
            client={client}
            sessions={confirmedSessions}
            onSave={(billedThrough) => onUpdateProject(project.id, { billedThrough })}
          />
        </section>

        <section className={panelClass({ padding: "lg" })}>
          <div className="mb-lg flex flex-wrap items-center justify-between gap-md">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Open tasks</h2>
              <p className="mt-0.5 text-[12px] text-text-muted">
                {doneCount} of {tasks.length} done
              </p>
            </div>
            <div className="flex items-center gap-sm">
              <Button variant="secondary" size="sm" onClick={onOpenTasks}>
                View all
              </Button>
              <Button size="sm" onClick={onAddTask}>
                <Plus size={14} />
                Add task
              </Button>
            </div>
          </div>
          {openTasks.length ? (
            <div className="divide-y divide-border-subtle">
              {openTasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-md py-md first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{task.title}</p>
                    <p className="text-xs text-text-muted">
                      {task.estimateMinutes ? `${task.estimateMinutes}m estimate` : "No estimate"}
                    </p>
                  </div>
                  <Badge variant={task.status === "doing" ? "accent" : "raised"}>
                    {task.status === "doing" ? "Doing" : "To do"}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-canvas p-xl text-center">
              <p className="text-sm font-medium text-text-primary">No open tasks</p>
              <p className="mt-xs text-xs text-text-muted">Create the first task for this project.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ProjectSettings({
  project,
  client,
  isPrivate,
  onEditProject,
  onPrivacyChange,
  onUpdateProject,
}: {
  project: Project;
  client?: Client;
  isPrivate: boolean;
  onEditProject: () => void;
  onPrivacyChange: (isPrivate: boolean) => void;
  onUpdateProject: (id: string, patch: Partial<Omit<Project, "id">>) => Promise<void>;
}) {
  const sessions = useApp((s) => s.sessions);
  const { notify } = useNotification();
  const confirmedSessions = useMemo(
    () =>
      sessions.filter(
        (session) => session.projectId === project.id && session.isDraft !== true && (session.state ?? "confirmed") === "confirmed"
      ),
    [sessions, project.id]
  );
  const [newTag, setNewTag] = useState("");
  const [description, setDescription] = useState(project.description || "");
  const visibleTags = (project.tags ?? []).filter((tag) => tag !== "public");

  useEffect(() => {
    setDescription(project.description || "");
  }, [project.id, project.description]);

  const saveDescription = async () => {
    const next = description;
    const previous = project.description || "";
    if (next === previous) return;
    try {
      await onUpdateProject(project.id, { description: next.trim() || null });
    } catch (err) {
      setDescription(previous);
      notify({
        title: "Couldn't save the description",
        description: err instanceof Error ? err.message : `"${project.name}" is unchanged.`,
        tone: "error",
      });
    }
  };

  const handleAddTag = async () => {
    const trimmed = newTag.trim();
    if (!trimmed) return;
    const currentTags = project.tags ?? [];
    if (!currentTags.includes(trimmed)) {
      try {
        await onUpdateProject(project.id, { tags: [...currentTags, trimmed] });
      } catch (err) {
        notify({
          title: "Couldn't add the tag",
          description: err instanceof Error ? err.message : `"${trimmed}" was not saved.`,
          tone: "error",
        });
        return;
      }
    }
    setNewTag("");
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="page-pad mx-auto flex w-full max-w-[760px] flex-col gap-lg">
        <section className={panelClass({ padding: "lg" })}>
          <div className="mb-md flex items-center justify-between gap-md">
            <h2 className="text-sm font-semibold text-text-primary">Project</h2>
            <Button variant="secondary" size="sm" onClick={onEditProject}>
              <PencilSimple size={13} />
              Edit details
            </Button>
          </div>
          <PropertyRow label="Client" value={client?.name ?? "No client"} />
          <PropertyRow label="Status" value={STATUS_LABELS[project.status ?? "active"]} />
          <PropertyRow label="Type" value={project.billable ? "Billable" : "Internal"} />
          <PropertyRow
            label="Budget"
            value={project.budget ? formatCurrency(Math.round(project.budget * 100)) : "Not set"}
          />
          <PropertyRow label="Timeline" value={formatDateRange(project.startDate, project.endDate)} />
          <PropertyRow label="Created" value={formatDate(project.createdAt)} />
        </section>

        <section className={panelClass({ padding: "lg" })}>
          <h2 className="mb-md text-sm font-semibold text-text-primary">Rate</h2>
          <RateEditor
            project={project}
            client={client}
            sessions={confirmedSessions}
            onUpdateProject={onUpdateProject}
          />
        </section>

        <section className={panelClass({ padding: "lg" })}>
          <h2 className="mb-md text-sm font-semibold text-text-primary">Description</h2>
          <textarea
            placeholder="Add context, scope, or handoff notes"
            className="min-h-[112px] w-full resize-none rounded-md border border-border-subtle bg-canvas px-sm py-sm text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            onBlur={() => void saveDescription()}
          />
        </section>

        <section className={panelClass({ padding: "lg" })}>
          <h2 className="mb-md text-sm font-semibold text-text-primary">Visibility</h2>
          <div className="grid max-w-[280px] grid-cols-2 gap-sm">
            <button
              type="button"
              onClick={() => onPrivacyChange(true)}
              className={cn(
                "flex items-center justify-center gap-xs rounded-md border px-sm py-sm text-xs font-medium transition-colors duration-fast",
                isPrivate
                  ? "border-accent bg-accent text-[var(--on-accent)]"
                  : "border-border-subtle text-text-secondary hover:bg-surface-mid hover:text-text-primary"
              )}
            >
              <Lock size={12} />
              Private
            </button>
            <button
              type="button"
              onClick={() => onPrivacyChange(false)}
              className={cn(
                "flex items-center justify-center gap-xs rounded-md border px-sm py-sm text-xs font-medium transition-colors duration-fast",
                !isPrivate
                  ? "border-accent bg-accent text-[var(--on-accent)]"
                  : "border-border-subtle text-text-secondary hover:bg-surface-mid hover:text-text-primary"
              )}
            >
              <LockOpen size={12} />
              Shared
            </button>
          </div>
        </section>

        <section className={panelClass({ padding: "lg" })}>
          <h2 className="mb-md text-sm font-semibold text-text-primary">Tags</h2>
          <div className="flex flex-wrap gap-sm">
            {visibleTags.length ? (
              visibleTags.map((tag) => (
                <Badge key={tag} variant="raised">
                  <Tag size={11} />
                  {tag}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-text-muted">No tags yet.</p>
            )}
          </div>
          <div className="mt-md flex gap-sm">
            <input
              value={newTag}
              onChange={(event) => setNewTag(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleAddTag();
              }}
              placeholder="Add tag"
              className="h-9 min-w-0 flex-1 rounded-md border border-border-subtle bg-canvas px-sm text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
            <Button variant="secondary" size="sm" onClick={() => void handleAddTag()}>
              Add
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function RateEditor({
  project,
  client,
  sessions,
  onUpdateProject,
}: {
  project: Project;
  client?: Client;
  sessions: Session[];
  onUpdateProject: (id: string, patch: Partial<Omit<Project, "id">>) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const rate = resolveHourlyRate(project, client);
  const billableSeconds = sessions.reduce(
    (sum, session) => (session.billable ? sum + session.durationSeconds : sum),
    0
  );
  const earnedCents = earningsCents(billableSeconds, rate.dollarsPerHour);

  const startEditing = () => {
    setDraft(project.hourlyRate != null && project.hourlyRate > 0 ? String(project.hourlyRate) : "");
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    const parsed = parseRateInput(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    try {
      await onUpdateProject(project.id, { hourlyRate: parsed.value });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the rate");
      setDraft(project.hourlyRate != null && project.hourlyRate > 0 ? String(project.hourlyRate) : "");
    } finally {
      setSaving(false);
    }
  };

  const sourceLabel =
    rate.source === "project"
      ? "Project rate"
      : rate.source === "client"
        ? `From ${client?.name ?? "client"}`
        : "Not set";

  return (
    <div className="flex flex-col gap-md">
      {editing ? (
        <div className="space-y-sm">
          <div className="flex items-center gap-sm">
            <span className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-md border border-border-subtle bg-surface-raised px-sm focus-within:border-accent">
              <span className="text-sm text-text-muted">$</span>
              <input
                autoFocus
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                aria-label="Project hourly rate in dollars"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void save();
                  if (event.key === "Escape") setEditing(false);
                }}
                placeholder={client?.hourlyRate ? String(client.hourlyRate) : "0.00"}
                className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
              />
              <span className="text-xs text-text-muted">/hr</span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void save()} loading={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
          <p className={cn("text-xs", error ? "text-error" : "text-text-muted")}>
            {error ??
              (client?.hourlyRate
                ? `Leave empty to inherit ${formatHourlyRate(client.hourlyRate)} from ${client.name}.`
                : "Leave empty to remove the rate.")}
          </p>
        </div>
      ) : (
        <div className="flex items-end justify-between gap-md">
          <div>
            <p className="text-2xl font-semibold leading-none text-text-primary">
              {rate.dollarsPerHour > 0 ? formatHourlyRate(rate.dollarsPerHour) : "Not set"}
            </p>
            <p className="mt-1 text-[12px] text-text-muted">
              {sourceLabel}
              {rate.dollarsPerHour > 0 ? ` · ${formatCurrency(earnedCents)} earned` : ""}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={startEditing}>
            <PencilSimple size={13} />
            {rate.source === "project" ? "Edit rate" : "Set rate"}
          </Button>
        </div>
      )}
      {!project.billable && (
        <p className="text-xs text-text-muted">
          This project is marked internal, so new sessions default to non-billable.
        </p>
      )}
    </div>
  );
}

function PropertyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-md border-b border-border-subtle py-md last:border-b-0">
      <p className="text-[13px] text-text-muted">{label}</p>
      <p className="truncate text-[13px] font-medium text-text-primary">{value}</p>
    </div>
  );
}

function formatDate(timestamp?: number) {
  if (!timestamp) return "Not set";
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateRange(startDate?: number, endDate?: number) {
  if (!startDate && !endDate) return "Not set";
  if (startDate && endDate) return `${formatDate(startDate)} – ${formatDate(endDate)}`;
  return startDate ? `Starts ${formatDate(startDate)}` : `Due ${formatDate(endDate)}`;
}
