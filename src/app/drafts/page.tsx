"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Archive, Clock } from "@/components/ui/icon";
import { AuthGuard } from "@/components/AuthGuard";
import { PageLayout, PageHeader, PageContent } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { AnalogSpot } from "@/components/AnalogSpot";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { SkeletonRows } from "@/components/ui/skeleton";
import { useApp } from "@/lib/store-supabase";
import { formatDate, formatDuration } from "@/lib/format";
import { indexById } from "@/lib/collections";
import { draftExpiresAt, draftReferenceTime, isExpiredDraft } from "@/lib/draft-sessions";
import { normalizeSession } from "@/lib/store/model";
import type { Session } from "@/lib/types";

function DraftsContent() {
  const router = useRouter();
  const sessions = useApp((s) => s.sessions);
  const tasks = useApp((s) => s.tasks);
  const projects = useApp((s) => s.projects);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);
  const reviewDraftSession = useApp((s) => s.reviewDraftSession);
  const deleteDraftSession = useApp((s) => s.deleteDraftSession);
  const pruneExpiredDrafts = useApp((s) => s.pruneExpiredDrafts);
  const reviewing = useRef(false);

  useEffect(() => {
    if (initialLoadComplete) void pruneExpiredDrafts();
  }, [initialLoadComplete, pruneExpiredDrafts]);

  const drafts = useMemo(
    () =>
      sessions
        .filter((session) => normalizeSession(session).state === "draft" && !isExpiredDraft(session, Date.now()))
        .slice()
        .sort((a, b) => draftReferenceTime(b) - draftReferenceTime(a)),
    [sessions]
  );
  const taskById = useMemo(() => indexById(tasks), [tasks]);
  const projectById = useMemo(() => indexById(projects), [projects]);

  if (!initialLoadComplete) {
    return (
      <WorkspaceLoading>
        <SkeletonRows rows={4} rowClassName="h-16" />
      </WorkspaceLoading>
    );
  }

  const review = async (draft: Session) => {
    if (reviewing.current) return;
    reviewing.current = true;
    try {
      if (!(await reviewDraftSession(draft.id))) return;
      router.push("/timer");
    } finally {
      reviewing.current = false;
    }
  };

  return (
    <PageLayout>
      <PageHeader
        title="Drafts"
        subtitle="Unconfirmed time. Confirm a draft before it counts in reports."
      />
      <PageContent>
        <div
          className="flex items-start gap-3 rounded-xl px-4 py-3"
          style={{ background: "var(--surface)", border: "1px solid var(--border-subtle)" }}
          role="status"
        >
          <Clock size={16} className="mt-0.5 shrink-0 text-text-muted" />
          <p className="text-[13px] leading-relaxed text-text-secondary">
            Drafts are removed automatically after 7 days. Confirm anything you still need before then.
          </p>
        </div>

        {drafts.length === 0 ? (
          <EmptyState
            icon={<AnalogSpot kind="sessions"><Archive size={20} /></AnalogSpot>}
            title="No drafts waiting"
            description="Saved drafts and unclassified AI time show up here until you confirm or discard them."
            action={{ label: "Open timer", onClick: () => router.push("/timer") }}
          />
        ) : (
          <div
            className="flex flex-col overflow-hidden rounded-xl"
            style={{ background: "var(--surface)", border: "1px solid var(--border-subtle)" }}
          >
            {drafts.map((draft, index) => {
              const task = taskById.get(draft.taskId);
              const project = projectById.get(draft.projectId);
              const expires = draftExpiresAt(draft);
              return (
                <div key={draft.id}>
                  <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-text-primary">
                        {task?.title ?? "Needs confirmation"}
                      </p>
                      <p className="text-[12px] text-text-muted">
                        {project?.name ?? "No project"} · {formatDuration(draft.durationSeconds)} · Not in reports
                      </p>
                      <p className="mt-1 text-[11px] text-text-faint">
                        Removes on {formatDate(new Date(expires))}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="secondary" onClick={() => review(draft)}>
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-error"
                        onClick={() => void deleteDraftSession(draft.id)}
                      >
                        Discard
                      </Button>
                    </div>
                  </div>
                  {index < drafts.length - 1 && (
                    <div className="mx-5 h-px" style={{ background: "var(--border-subtle)" }} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </PageContent>
    </PageLayout>
  );
}

export default function DraftsPage() {
  return (
    <AuthGuard>
      <DraftsContent />
    </AuthGuard>
  );
}
