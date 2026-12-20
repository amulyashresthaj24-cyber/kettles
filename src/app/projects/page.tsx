"use client";

import { AnalogSpot } from "@/components/AnalogSpot";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  PencilSimple,
  Trash,
  Archive,
  ArrowClockwise,
  MagnifyingGlass,
  FolderOpen,
  DotsThreeVertical,
} from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import { formatCurrency, formatDuration } from "@/lib/format";
import { formatHourlyRate } from "@/lib/rates";
import { budgetBarClass } from "@/lib/budget";
import {
  ALL_CLIENTS_KEY,
  NO_CLIENT_KEY,
  buildProjectListRows,
  filterProjectRows,
  groupProjectRowsByClient,
  isProjectArchived,
  type ProjectListRow,
} from "@/lib/projects-list";
import { cn } from "@/lib/utils";
import { panelClass } from "@/components/ui/system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AddProjectModal } from "@/components/AddProjectModal";
import { EditProjectModal } from "@/components/EditProjectModal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useNotification } from "@/components/ui/notification";
import { SkeletonRows } from "@/components/ui/skeleton";
import { PageLayout, PageHeader, PageToolbar, PageContent } from "@/components/layout";
import type { Project } from "@/lib/types";
import { ProjectMark } from "@/components/ProjectMark";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const TABLE_GRID =
  "grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_84px_80px_96px_132px_36px] items-center gap-md";

export default function ProjectsPage() {
  const router = useRouter();
  const { notify } = useNotification();
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const sessions = useApp((s) => s.sessions);
  const deleteProject = useApp((s) => s.deleteProject);
  const archiveProject = useApp((s) => s.archiveProject);
  const restoreProject = useApp((s) => s.restoreProject);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);

  const [openAdd, setOpenAdd] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [searchQuery, setSearchQuery] = useState("");
  const [clientKey, setClientKey] = useState(ALL_CLIENTS_KEY);
  const [missingRateOnly, setMissingRateOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const rows = useMemo(
    () => buildProjectListRows(projects, clients, sessions),
    [projects, clients, sessions]
  );

  const filteredRows = useMemo(
    () =>
      filterProjectRows(rows, {
        query: searchQuery,
        clientKey,
        missingRateOnly,
        archived: showArchived,
      }),
    [rows, searchQuery, clientKey, missingRateOnly, showArchived]
  );

  const groups = useMemo(() => groupProjectRowsByClient(filteredRows), [filteredRows]);

  const activeProjectCount = useMemo(
    () => projects.filter((project) => !isProjectArchived(project)).length,
    [projects]
  );

  const archivedProjectCount = useMemo(
    () => projects.filter((project) => isProjectArchived(project)).length,
    [projects]
  );

  const missingRateCount = useMemo(
    () => rows.filter((row) => !isProjectArchived(row.project) && row.missingRate).length,
    [rows]
  );

  const clientOptions = useMemo(() => {
    const used = new Map<string, string>();
    for (const row of rows) {
      if (row.client) used.set(row.client.id, row.client.name);
    }
    return Array.from(used.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    setOpenEdit(true);
  };

  const handleEditClose = () => {
    setOpenEdit(false);
    setEditingProject(undefined);
  };

  const handleArchiveToggle = async (project: Project, direction: "archive" | "restore") => {
    const apply = direction === "archive" ? archiveProject : restoreProject;
    const undo = direction === "archive" ? restoreProject : archiveProject;
    try {
      await apply(project.id);
      notify({
        title: direction === "archive" ? "Project archived" : "Project restored",
        description: `"${project.name}"`,
        tone: "success",
        action: {
          label: "Undo",
          onClick: () => {
            undo(project.id).catch((err) =>
              notify({
                title: "Undo failed",
                description: errorMessage(err, "Could not revert that change."),
                tone: "error",
              })
            );
          },
        },
      });
    } catch (err) {
      notify({
        title: direction === "archive" ? "Couldn't archive project" : "Couldn't restore project",
        description: errorMessage(err, `"${project.name}" is unchanged.`),
        tone: "error",
      });
    }
  };

  const filtersActive = !!searchQuery || clientKey !== ALL_CLIENTS_KEY || missingRateOnly;

  return (
    <PageLayout>
      <PageHeader
        title="Projects"
        subtitle={
          showArchived
            ? `${archivedProjectCount} archived ${archivedProjectCount === 1 ? "project" : "projects"}`
            : `${activeProjectCount} active ${activeProjectCount === 1 ? "project" : "projects"}`
        }
        action={
          !showArchived && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setOpenAdd(true)}
              className="gap-1.5"
            >
              <Plus size={14} />
              New Project
            </Button>
          )
        }
      />

      <PageToolbar
        left={
          <>
            <div className="relative min-w-[220px] flex-1">
              <MagnifyingGlass
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint"
              />
              <Input
                type="search"
                aria-label="Search projects or clients"
                placeholder="Search projects or clients"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="h-9 border-border-subtle bg-surface-mid pl-9 text-[14px]"
              />
            </div>
            <Select
              aria-label="Filter by client"
              value={clientKey}
              onChange={(event) => setClientKey(event.target.value)}
              size="sm"
              className="min-w-[160px]"
            >
              <option value={ALL_CLIENTS_KEY}>All clients</option>
              {clientOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
              <option value={NO_CLIENT_KEY}>No client</option>
            </Select>
          </>
        }
        right={
          <>
            <Button
              type="button"
              variant={missingRateOnly ? "primary" : "secondary"}
              size="sm"
              onClick={() => setMissingRateOnly((value) => !value)}
            >
              Missing rate
              {missingRateCount > 0 && (
                <span className="ml-0.5 rounded-full bg-surface px-1.5 py-0.5 text-[11px] leading-none text-text-secondary">
                  {missingRateCount}
                </span>
              )}
            </Button>
            <Button
              type="button"
              variant={showArchived ? "primary" : "secondary"}
              size="sm"
              onClick={() => setShowArchived((value) => !value)}
              className="gap-1.5"
              title={`${archivedProjectCount} archived project(s)`}
            >
              <Archive size={14} />
              Archived
              {archivedProjectCount > 0 && (
                <span className="ml-0.5 rounded-full bg-surface px-1.5 py-0.5 text-[11px] leading-none text-text-secondary">
                  {archivedProjectCount}
                </span>
              )}
            </Button>
          </>
        }
      />

      <PageContent>
        {missingRateCount > 0 && !showArchived && !missingRateOnly && (
          <button
            type="button"
            onClick={() => setMissingRateOnly(true)}
            className="w-full rounded-lg border border-border-subtle bg-surface-raised px-lg py-md text-left text-[13px] text-text-secondary transition-colors duration-fast hover:bg-surface-mid"
          >
            {missingRateCount} billable {missingRateCount === 1 ? "project has" : "projects have"} no
            hourly rate. Earnings stay at zero until a rate is set.
          </button>
        )}

        <section className={panelClass({ padding: "none", className: "flex flex-col overflow-hidden" })}>
          {!initialLoadComplete ? (
            <WorkspaceLoading>
              <SkeletonRows rows={4} className="p-4" rowClassName="h-16" />
            </WorkspaceLoading>
          ) : filteredRows.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-md px-6 py-10 text-center">
              <AnalogSpot kind="projects">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-md text-text-muted"
                  style={{ background: "var(--border-subtle)" }}
                >
                  <FolderOpen size={18} />
                </div>
              </AnalogSpot>
              <div className="flex flex-col gap-xs">
                <h2 className="text-[16px] font-semibold text-text-primary">
                  {filtersActive
                    ? "No projects match these filters"
                    : showArchived
                      ? "No archived projects"
                      : "No projects yet"}
                </h2>
                <p className="max-w-[360px] text-[14px] leading-5 text-text-muted">
                  {filtersActive
                    ? "Try a different name, client, or clear the filters."
                    : showArchived
                      ? "Archived projects will appear here when you move active work out of the main list."
                      : "Create a project to organize tasks, sessions, and billable work."}
                </p>
              </div>
              {!showArchived && !filtersActive && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setOpenAdd(true)}
                  className="gap-1.5"
                >
                  <Plus size={14} />
                  New Project
                </Button>
              )}
            </div>
          ) : (
            <div>
              <div
                className={cn(
                  TABLE_GRID,
                  "hidden border-b border-border-subtle px-lg py-sm text-[11px] font-medium uppercase tracking-[0.04em] text-text-faint md:grid"
                )}
              >
                <span>Project</span>
                <span>Client</span>
                <span>Rate</span>
                <span className="text-right">Tracked</span>
                <span className="text-right">Unbilled</span>
                <span>Budget</span>
                <span className="sr-only">Actions</span>
              </div>

              {groups.map((group) => (
                <div key={group.key}>
                  <div className="flex items-center justify-between border-b border-border-subtle bg-canvas px-lg py-sm">
                    <p className="text-[12px] font-semibold text-text-secondary">
                      {group.label}
                      <span className="ml-1.5 font-medium text-text-faint">({group.rows.length})</span>
                    </p>
                    <p className="text-[12px] tabular-nums text-text-muted">
                      {formatDuration(group.rows.reduce((sum, row) => sum + row.trackedSeconds, 0))}
                    </p>
                  </div>
                  {group.rows.map((row) => (
                    <ProjectTableRow
                      key={row.id}
                      row={row}
                      archivedView={showArchived}
                      onOpen={() => router.push(`/projects/view?id=${row.id}`)}
                      onEdit={() => handleEdit(row.project)}
                      onArchive={() => handleArchiveToggle(row.project, "archive")}
                      onRestore={() => handleArchiveToggle(row.project, "restore")}
                      onDelete={() => setDeleteTarget(row.project)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      </PageContent>

      <AddProjectModal open={openAdd} onClose={() => setOpenAdd(false)} />

      <EditProjectModal open={openEdit} project={editingProject} onClose={handleEditClose} />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete project?"
        description={`"${deleteTarget?.name ?? "This project"}" and all of its tasks will be deleted. Time already logged is kept but no longer linked to a project. This can't be undone.`}
        pending={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setIsDeleting(true);
          try {
            await deleteProject(deleteTarget.id);
            setDeleteTarget(null);
          } catch (err) {
            notify({
              title: "Couldn't delete project",
              description: errorMessage(err, `"${deleteTarget.name}" is still here.`),
              tone: "error",
            });
            setDeleteTarget(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </PageLayout>
  );
}

function ProjectTableRow({
  row,
  archivedView,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  row: ProjectListRow;
  archivedView: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const archived = isProjectArchived(row.project);
  const rateLabel = !row.project.billable
    ? "Internal"
    : row.rate.dollarsPerHour > 0
      ? formatHourlyRate(row.rate.dollarsPerHour)
      : "No rate";
  const unbilledLabel =
    row.unbilledEarningsCents > 0
      ? formatCurrency(row.unbilledEarningsCents)
      : row.unbilledBillableSeconds > 0
        ? formatDuration(row.unbilledBillableSeconds)
        : "—";

  return (
    <div
      className={cn(
        "border-b border-border-subtle last:border-b-0",
        archived && "opacity-75"
      )}
    >
      <div className="flex items-start gap-sm px-lg py-md md:hidden">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-md text-left">
          <ProjectMark project={row.project} size={28} className={cn(archived && "opacity-50")} />
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-[14px] font-semibold text-text-primary", archived && "line-through text-text-muted")}>
              {row.project.name}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-text-muted">
              {row.clientName} · {rateLabel}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-text-secondary">
              {formatDuration(row.trackedSeconds)} tracked
              {unbilledLabel !== "—" ? ` · ${unbilledLabel} unbilled` : ""}
            </p>
            {row.budgetHealth && <BudgetCell health={row.budgetHealth} />}
          </div>
        </button>
        <ProjectRowMenu
          archivedView={archivedView}
          onEdit={onEdit}
          onArchive={onArchive}
          onRestore={onRestore}
          onDelete={onDelete}
        />
      </div>

      <div className={cn(TABLE_GRID, "hidden px-lg py-md hover:bg-surface-mid md:grid")}>
        <button type="button" onClick={onOpen} className="flex min-w-0 items-center gap-md text-left">
          <ProjectMark project={row.project} size={24} className={cn(archived && "opacity-50")} />
          <span
            className={cn(
              "truncate text-[14px] font-semibold text-text-primary",
              archived && "text-text-muted line-through"
            )}
          >
            {row.project.name}
          </span>
        </button>
        <button type="button" onClick={onOpen} className="truncate text-left text-[13px] text-text-secondary">
          {row.clientName}
        </button>
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "text-left text-[13px] tabular-nums",
            row.missingRate ? "text-warning" : "text-text-secondary"
          )}
        >
          {rateLabel}
        </button>
        <button type="button" onClick={onOpen} className="text-right text-[13px] tabular-nums text-text-secondary">
          {row.trackedSeconds > 0 ? formatDuration(row.trackedSeconds) : "—"}
        </button>
        <button type="button" onClick={onOpen} className="text-right text-[13px] tabular-nums text-text-secondary">
          {unbilledLabel}
        </button>
        <button type="button" onClick={onOpen} className="min-w-0 text-left">
          {row.budgetHealth ? <BudgetCell health={row.budgetHealth} /> : <span className="text-[13px] text-text-faint">—</span>}
        </button>
        <ProjectRowMenu
          archivedView={archivedView}
          onEdit={onEdit}
          onArchive={onArchive}
          onRestore={onRestore}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}

function BudgetCell({ health }: { health: NonNullable<ProjectListRow["budgetHealth"]> }) {
  const spent = formatCurrency(Math.round(health.spentDollars * 100));
  const budget = formatCurrency(Math.round(health.budgetDollars * 100));
  return (
    <div className="min-w-0" title={`${spent} of ${budget}`}>
      <p className="truncate text-[12px] tabular-nums text-text-secondary">
        {Math.round(health.usedPct)}% used
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-mid">
        <div
          className={cn("h-full rounded-full", budgetBarClass(health.status))}
          style={{ width: `${Math.min(100, health.usedPct)}%` }}
        />
      </div>
    </div>
  );
}

function ProjectRowMenu({
  archivedView,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  archivedView: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-label="Project actions"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring"
      >
        <DotsThreeVertical size={16} />
      </button>
      <AnchoredOverlay open={open} anchorRef={anchorRef} onClose={() => setOpen(false)} padded={false}>
        <div className="min-w-[160px] py-1">
          {!archivedView && (
            <>
              <MenuItem
                icon={<PencilSimple size={14} />}
                label="Edit"
                onClick={() => {
                  setOpen(false);
                  onEdit();
                }}
              />
              <MenuItem
                icon={<Archive size={14} />}
                label="Archive"
                onClick={() => {
                  setOpen(false);
                  onArchive();
                }}
              />
            </>
          )}
          {archivedView && (
            <MenuItem
              icon={<ArrowClockwise size={14} />}
              label="Restore"
              onClick={() => {
                setOpen(false);
                onRestore();
              }}
            />
          )}
          <MenuItem
            icon={<Trash size={14} />}
            label={archivedView ? "Delete permanently" : "Delete"}
            danger
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          />
        </div>
      </AnchoredOverlay>
    </>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-sm px-3 py-2 text-left text-[13px] transition-colors duration-fast hover:bg-surface-mid",
        danger ? "text-error" : "text-text-secondary hover:text-text-primary"
      )}
    >
      {icon}
      {label}
    </button>
  );
}
