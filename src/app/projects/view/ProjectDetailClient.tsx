"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store-supabase";
import { Button } from "@/components/ui/button";
import { ProjectWorkspace } from "@/components/ProjectWorkspace";
import { KettleLoader } from "@/components/KettleLoader";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { ErrorBoundary } from "@/components/ErrorBoundary";

export default function ProjectDetailClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get("id") ?? "";

  const projects = useApp((s) => s.projects);
  const tasks = useApp((s) => s.tasks);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);

  const project = useMemo(
    () => projects.find((p) => p.id === projectId),
    [projects, projectId]
  );

  const projectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === projectId && !t.archived && !t.deletedAt),
    [tasks, projectId]
  );

  if (!initialLoadComplete) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-base">
        <WorkspaceLoading>
          <KettleLoader message="Loading project details..." />
        </WorkspaceLoading>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-base">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-text-primary mb-2">
            Project not found
          </h1>
          <p className="text-text-secondary mb-6">
            The project you&apos;re looking for doesn&apos;t exist.
          </p>
          <Button onClick={() => router.push("/projects")}>
            Back to Projects
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary label="The project workspace" className="m-6">
      <ProjectWorkspace
        project={project}
        tasks={projectTasks}
        onBack={() => router.push("/projects")}
      />
    </ErrorBoundary>
  );
}
