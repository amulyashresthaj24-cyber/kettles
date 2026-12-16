"use client";

import { AnalogSpot } from "@/components/AnalogSpot";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  PencilSimple,
  Trash,
  CurrencyDollar,
  Archive,
  ArrowClockwise,
  MagnifyingGlass,
  FolderOpen,
} from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import { formatHourlyRate, resolveHourlyRate } from "@/lib/rates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AddProjectModal } from "@/components/AddProjectModal";
import { EditProjectModal } from "@/components/EditProjectModal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useNotification } from "@/components/ui/notification";
import { SkeletonRows } from "@/components/ui/skeleton";
import { PageLayout, PageHeader, PageToolbar, PageContent } from "@/components/layout";
import type { Project } from "@/lib/types";
import { ProjectMark } from "@/components/ProjectMark";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export default function ProjectsPage() {
  const router = useRouter();
  const { notify } = useNotification();
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const deleteProject = useApp((s) => s.deleteProject);
  const archiveProject = useApp((s) => s.archiveProject);
  const restoreProject = useApp((s) => s.restoreProject);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);

  const [openAdd, setOpenAdd] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredProjects = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return projects.filter((project) => {
      const matchesSearch = project.name?.toLowerCase().includes(normalizedQuery);
      const isArchived = project.archived || project.status === "archived";

      if (showArchived) {
        return matchesSearch && isArchived;
      }

      return matchesSearch && !isArchived;
    });
  }, [projects, searchQuery, showArchived]);

  const activeProjectCount = useMemo(
    () => projects.filter((project) => !(project.archived || project.status === "archived")).length,
    [projects]
  );

  const archivedProjectCount = useMemo(
    () => projects.filter((project) => project.archived || project.status === "archived").length,
    [projects]
  );

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    setOpenEdit(true);
  };

  const handleDelete = (project: Project) => {
    setDeleteTarget(project);
  };

  const handleEditClose = () => {
    setOpenEdit(false);
    setEditingProject(undefined);
  };

  // archiveProject/restoreProject reject on failure. Called bare, that surfaced
  // as an unhandled rejection and the card silently stayed put.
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

      <PageContent>
        <section className="flex flex-col gap-md rounded-lg p-lg" style={{ background: "var(--surface-raised)", border: "1px solid var(--border-subtle)" }}>
        <div className="flex flex-col gap-md lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint"
            />
            <Input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="h-9 border-border-subtle bg-surface-mid pl-9 text-[14px]"
            />
          </div>

          <Button
            type="button"
            variant={showArchived ? "primary" : "secondary"}
            size="sm"
            onClick={() => setShowArchived((value) => !value)}
            className="gap-1.5 self-start lg:self-auto"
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
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm border-t border-border-subtle pt-md">
          <p className="text-[13px] font-medium text-text-muted">
            Showing {filteredProjects.length}{" "}
            {filteredProjects.length === 1 ? "project" : "projects"}
          </p>

          {searchQuery && (
            <Button
              type="button"
              variant="subtle"
              size="xs"
              onClick={() => setSearchQuery("")}
            >
              Clear search
            </Button>
          )}
        </div>
      </section>

      <section className="flex flex-col overflow-hidden rounded-lg" style={{ background: "var(--surface-raised)", border: "1px solid var(--border-subtle)" }}>
        {/* Projects are not persisted locally, so without this gate a cold load
            flashes "No projects yet" at users who have plenty. */}
        {!initialLoadComplete ? (
          <WorkspaceLoading>
            <SkeletonRows rows={4} className="p-4" rowClassName="h-16" />
          </WorkspaceLoading>
        ) : filteredProjects.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-md px-6 py-10 text-center">
            <AnalogSpot kind="projects"><div className="flex h-10 w-10 items-center justify-center rounded-md text-text-muted" style={{ background: "var(--border-subtle)" }}>
              <FolderOpen size={18} />
            </div></AnalogSpot>
            <div className="flex flex-col gap-xs">
              <h2 className="text-[16px] font-semibold text-text-primary">
                {searchQuery
                  ? "No projects match your search"
                  : showArchived
                    ? "No archived projects"
                    : "No projects yet"}
              </h2>
              <p className="max-w-[360px] text-[14px] leading-5 text-text-muted">
                {searchQuery
                  ? "Try a different project name or clear the search."
                  : showArchived
                    ? "Archived projects will appear here when you move active work out of the main list."
                    : "Create a project to organize tasks, sessions, and billable work."}
              </p>
            </div>
            {!showArchived && !searchQuery && (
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
          <div className="divide-y divide-border-subtle">
            {filteredProjects.map((project) => {
              const client = project.clientId
                ? clients.find((candidate) => candidate.id === project.clientId)
                : undefined;
              const rate = resolveHourlyRate(project, client);
              const isArchived = project.archived || project.status === "archived";

              return (
                <article
                  key={project.id}
                  onClick={() => router.push(`/projects/view?id=${project.id}`)}
                  className={cn(
                    "group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-lg px-lg py-md transition-colors duration-fast ease-out hover:bg-surface-mid focus-within:bg-surface-mid",
                    isArchived && "opacity-75"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-md transition duration-base ease-out group-hover:gap-[18px]">
                    <ProjectMark
                      project={project}
                      size={28}
                      className={cn("ring-2 ring-surface-raised/70 transition duration-base ease-out group-hover:ring-4", isArchived && "opacity-50")}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-sm transition duration-base ease-out group-hover:gap-md">
                        <h3
                          className={cn(
                            "truncate text-[15px] font-semibold leading-5 tracking-[0.005em]",
                            isArchived
                              ? "text-text-muted line-through"
                              : "text-text-primary"
                          )}
                        >
                          {project.name}
                        </h3>
                        {isArchived && (
                          <Badge variant="raised">
                            Archived
                          </Badge>
                        )}

                        {/* Client and rate stay visible on touch. Desktop reveals them on hover. */}
                        {client && (
                          <Badge 
                            variant="raised" 
                            className="pointer-events-none max-w-full origin-left scale-100 opacity-100 transition duration-base ease-out md:scale-95 md:opacity-0 md:group-hover:scale-100 md:group-hover:opacity-100"
                          >
                            <span className="truncate">{client.name}</span>
                          </Badge>
                        )}
                        {project.billable && (
                          <Badge 
                            variant="accent" 
                            className="pointer-events-none origin-left scale-100 opacity-100 transition duration-base ease-out md:scale-95 md:opacity-0 md:group-hover:scale-100 md:group-hover:opacity-100"
                          >
                            <CurrencyDollar size={11} />
                            {rate.dollarsPerHour > 0 ? formatHourlyRate(rate.dollarsPerHour) : "Billable"}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-xs opacity-80 transition-opacity group-hover:opacity-100">
                    {!showArchived ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleEdit(project);
                          }}
                          aria-label="Edit project"
                          title="Edit"
                        >
                          <PencilSimple size={15} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleArchiveToggle(project, "archive");
                          }}
                          aria-label="Archive project"
                          title="Archive"
                        >
                          <Archive size={15} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDelete(project);
                          }}
                          className="hover:text-status-error"
                          aria-label="Delete project"
                          title="Delete"
                        >
                          <Trash size={15} />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleArchiveToggle(project, "restore");
                          }}
                          className="hover:text-status-success"
                          aria-label="Restore project"
                          title="Restore"
                        >
                          <ArrowClockwise size={15} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDelete(project);
                          }}
                          className="hover:text-status-error"
                          aria-label="Delete project permanently"
                          title="Delete permanently"
                        >
                          <Trash size={15} />
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <AddProjectModal open={openAdd} onClose={() => setOpenAdd(false)} />

      <EditProjectModal
        open={openEdit}
        project={editingProject}
        onClose={handleEditClose}
      />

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
      </PageContent>
    </PageLayout>
  );
}
