"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, EnvelopeSimple, Receipt } from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import { accountDisplayName, formatCurrency, formatDuration } from "@/lib/format";
import {
  buildInvoiceLedger,
  formatInvoiceText,
  invoiceMailto,
  selectInvoiceDraft,
  sessionMatchesInvoiceLine,
  UNASSIGNED_PROJECT_ID,
  type InvoiceDraft,
} from "@/lib/invoice";
import { sessionInvoiceBilled, shouldAdvanceBilledThrough } from "@/lib/billed";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AnalogSpot } from "@/components/AnalogSpot";
import { EmptyState } from "@/components/ui/empty-state";
import { useNotification } from "@/components/ui/notification";
import { Panel, Stat } from "@/components/ui/panel";
import { ui } from "@/components/ui/system";
import { PageLayout, PageHeader, PageContent } from "@/components/layout";
import { AuthGuard } from "@/components/AuthGuard";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { SkeletonRows } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function InvoicesContent() {
  const sessions = useApp((s) => s.sessions);
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const user = useApp((s) => s.user);
  const profileName = useApp((s) => s.profile?.fullName);
  const fromName = accountDisplayName(user?.name, profileName);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);
  const updateProject = useApp((s) => s.updateProject);
  const markSessionsBilledThrough = useApp((s) => s.markSessionsBilledThrough);
  const { notify } = useNotification();
  const router = useRouter();

  const ledger = useMemo(
    () => buildInvoiceLedger(sessions, projects, clients),
    [sessions, projects, clients]
  );

  const [preferredId, setPreferredId] = useState<string | null>(null);
  const [queryReady, setQueryReady] = useState(false);
  const [marking, setMarking] = useState(false);
  const [preparedAt, setPreparedAt] = useState(() => Date.now());

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("client")?.trim() || null;
    if (id) setPreferredId(id);
    setQueryReady(true);
  }, []);

  useEffect(() => {
    const refreshPrepared = () => {
      if (document.visibilityState === "visible") setPreparedAt(Date.now());
    };
    document.addEventListener("visibilitychange", refreshPrepared);
    return () => document.removeEventListener("visibilitychange", refreshPrepared);
  }, []);

  const selected = queryReady ? selectInvoiceDraft(ledger.drafts, preferredId) : null;
  const missingPreferred = queryReady && preferredId != null && selected == null;
  const ready = initialLoadComplete && queryReady;

  const preparedOn = new Date(preparedAt);
  const text = selected
    ? formatInvoiceText(selected, { fromName, preparedOn })
    : "";
  const mailto = selected ? invoiceMailto(selected, text) : null;

  const copyDraft = async (draft: InvoiceDraft) => {
    if (!ready) return;
    const body = formatInvoiceText(draft, { fromName, preparedOn: new Date() });
    try {
      await navigator.clipboard.writeText(body);
      notify({
        title: "Invoice draft copied",
        description: `Paste it into a note for ${draft.clientName}.`,
        tone: "success",
      });
    } catch {
      notify({
        title: "Couldn't copy the draft",
        description: "Select the text in the preview and copy it from there.",
        tone: "error",
      });
    }
  };

  const markBilled = async (draft: InvoiceDraft) => {
    if (!ready) return;
    const known = draft.lines.filter((line) => line.knownProject);
    const lines = known.filter((line) => {
      const current = projects.find((project) => project.id === line.projectId);
      return shouldAdvanceBilledThrough(current?.billedThrough, line.billedThrough);
    });
    const loose = draft.lines.filter((line) => !line.knownProject);
    if (lines.length === 0 && loose.length === 0) {
      notify({
        title: known.length === 0 ? "Nothing to mark" : "Already billed",
        description:
          known.length === 0
            ? "These hours aren't attached to a project you can close."
            : "These projects are already billed through the latest open day.",
        tone: known.length === 0 ? "error" : "info",
      });
      return;
    }
    setMarking(true);
    const failed: string[] = [];
    for (const line of lines) {
      try {
        await updateProject(line.projectId, { billedThrough: line.billedThrough });
      } catch (err) {
        failed.push(
          err instanceof Error && err.message
            ? `${line.projectName}: ${err.message}`
            : line.projectName
        );
      }
    }
    for (const line of loose) {
      const ids = sessions
        .filter(
          (session) =>
            sessionMatchesInvoiceLine(session, line) &&
            !!session.endedAt &&
            session.isDraft !== true &&
            (session.state ?? "confirmed") === "confirmed" &&
            !sessionInvoiceBilled(session, null) &&
            session.endedAt <= line.latestEndedAt
        )
        .map((session) => session.id);
      try {
        await markSessionsBilledThrough(ids, line.billedThrough);
      } catch (err) {
        failed.push(
          err instanceof Error && err.message
            ? `${line.projectName}: ${err.message}`
            : line.projectName
        );
      }
    }
    setMarking(false);
    if (failed.length === 0) {
      notify({
        title: "Marked billed",
        description: `${draft.clientName} is closed through the latest unbilled day on each line.`,
        tone: "success",
      });
      return;
    }
    notify({
      title: "Some lines didn't update",
      description: failed.join(" "),
      tone: "error",
    });
  };

  return (
    <PageLayout>
      <PageHeader
        title="Invoices"
        subtitle="Unbilled time, grouped by client, ready to paste into an email."
        action={
          ready && selected ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="gap-1.5"
                onClick={() => void copyDraft(selected)}
              >
                <Copy size={14} />
                Copy draft
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={marking}
                onClick={() => void markBilled(selected)}
              >
                Mark billed
              </Button>
            </div>
          ) : undefined
        }
      />

      <PageContent>
        {!ready && (
          <WorkspaceLoading>
            <SkeletonRows rows={4} rowClassName="h-16" />
          </WorkspaceLoading>
        )}

        {ready && missingPreferred && ledger.drafts.length === 0 && (
          <Panel padding="2xl">
            <EmptyState
              icon={<AnalogSpot kind="invoices"><Receipt size={18} /></AnalogSpot>}
              title="No unbilled time for this client"
              description="Confirmed time shows up here until you mark the project billed. Log a session, then come back."
              action={{ label: "Open the timer", onClick: () => router.push("/timer") }}
            />
          </Panel>
        )}

        {ready && !missingPreferred && ledger.drafts.length === 0 && (
          <Panel padding="2xl">
            <EmptyState
              icon={<AnalogSpot kind="invoices"><Receipt size={18} /></AnalogSpot>}
              title="Nothing waiting to invoice"
              description="Confirmed time shows up here until you mark the project billed. Log a session, then come back."
              action={{ label: "Open the timer", onClick: () => router.push("/timer") }}
            />
          </Panel>
        )}

        {ready && ledger.drafts.length > 0 && (
          <>
            <div className="lcd-cluster grid grid-cols-2 gap-3 md:grid-cols-3">
              <Stat
                layout="label-first"
                label="Ready to invoice"
                value={formatCurrency(ledger.totalEarningsCents)}
                hint="Across open drafts"
                tone={ledger.totalEarningsCents > 0 ? "positive" : "default"}
              />
              <Stat
                layout="label-first"
                label="Unbilled time"
                value={formatDuration(ledger.totalSeconds)}
                hint={`${ledger.drafts.length} draft${ledger.drafts.length === 1 ? "" : "s"}`}
              />
              {selected && (
                <Stat
                  layout="label-first"
                  label="This draft"
                  value={formatCurrency(selected.totalEarningsCents)}
                  hint={selected.clientName}
                  className="col-span-2 md:col-span-1"
                />
              )}
            </div>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
              <div className="flex flex-col gap-2" role="listbox" aria-label="Invoice drafts">
                {ledger.drafts.map((draft) => {
                  const active = selected != null && draft.id === selected.id;
                  return (
                    <button
                      key={draft.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => setPreferredId(draft.id)}
                      className={cn(
                        "focus-ring flex flex-col gap-1 rounded-lg border px-4 py-3 text-left transition-colors duration-fast",
                        active
                          ? "border-accent bg-accent/10"
                          : "border-border-subtle bg-surface-raised hover:border-border"
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-text-primary">
                          {draft.clientName}
                        </span>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-text-primary">
                          {formatCurrency(draft.totalEarningsCents)}
                        </span>
                      </span>
                      <span className="text-[12px] text-text-muted">
                        {formatDuration(draft.totalSeconds)} · {draft.lines.length}{" "}
                        {draft.lines.length === 1 ? "project" : "projects"}
                      </span>
                      {draft.missingRate && (
                        <span className="text-[11px] text-warning">No rate on some hours</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selected ? (
                <Panel padding="none" className="overflow-hidden">
                  <div className="flex flex-col gap-4 border-b border-border-subtle px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className={ui.eyebrow}>Draft</p>
                      <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.02em] text-text-primary">
                        {selected.clientName}
                      </h2>
                      <p className={cn(ui.body, "mt-1")}>
                        {selected.clientEmail ?? "No email on this client."} Marking billed sets each
                        project through its latest unbilled day. You can move that date later on the
                        project.
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {mailto ? (
                        <Button asChild variant="secondary" size="sm" className="gap-1.5">
                          <a
                            href={mailto}
                            onClick={(event) => {
                              const body = formatInvoiceText(selected, {
                                fromName,
                                preparedOn: new Date(),
                              });
                              const href = invoiceMailto(selected, body);
                              if (href) event.currentTarget.href = href;
                            }}
                          >
                            <EnvelopeSimple size={14} />
                            Email
                          </a>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => void copyDraft(selected)}
                        >
                          <Copy size={14} />
                          {selected.clientEmail ? "Copy — too long to email" : "Copy draft"}
                        </Button>
                      )}
                    </div>
                  </div>

                  <ul className="flex flex-col">
                    {selected.lines.map((line) => (
                      <li key={line.projectId} className="border-b border-border-subtle px-5 py-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-[14px] font-semibold text-text-primary">{line.projectName}</p>
                          <p className="text-[14px] font-semibold tabular-nums text-text-primary">
                            {formatCurrency(line.earningsCents)}
                          </p>
                        </div>
                        <p className="mt-1 text-[12px] text-text-muted">
                          {line.billableSeconds > 0
                            ? `${formatDuration(line.billableSeconds)} · ${line.rateLabel}`
                            : `${formatDuration(line.nonBillableSeconds)} non-billable`}
                          {line.nonBillableSeconds > 0 && line.billableSeconds > 0
                            ? ` · ${formatDuration(line.nonBillableSeconds)} not charged`
                            : ""}
                          {" · "}
                          {line.sessionCount} {line.sessionCount === 1 ? "session" : "sessions"}
                        </p>
                        {line.notes.length > 0 && (
                          <ul className="mt-2 flex flex-col gap-1">
                            {line.notes.map((note) => (
                              <li key={note} className="text-[12px] text-text-secondary">
                                {note}
                              </li>
                            ))}
                            {line.notesOmitted > 0 && (
                              <li className="text-[12px] text-text-faint">
                                + {line.notesOmitted} more note{line.notesOmitted === 1 ? "" : "s"} in Kettles
                              </li>
                            )}
                          </ul>
                        )}
                        {!line.knownProject && (
                          <Badge variant="warning" className="mt-2">
                            {line.projectId === UNASSIGNED_PROJECT_ID
                              ? "No project attached"
                              : "Project no longer in the workspace"}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>

                  <div className="bg-surface-mid/60 px-5 py-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="text-[12px] font-medium text-text-muted">Amount due</span>
                      <span className="text-[20px] font-semibold tabular-nums tracking-[-0.03em] text-text-primary">
                        {formatCurrency(selected.totalEarningsCents)}
                      </span>
                    </div>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-surface px-3 py-3 font-mono text-[12px] leading-relaxed text-text-secondary">
                      {text}
                    </pre>
                  </div>
                </Panel>
              ) : (
                <Panel padding="2xl">
                  <EmptyState
                    icon={<AnalogSpot kind="invoices"><Receipt size={18} /></AnalogSpot>}
                    title="No unbilled time for this client"
                    description="Pick another client from the list to open their draft."
                  />
                </Panel>
              )}
            </div>
          </>
        )}
      </PageContent>
    </PageLayout>
  );
}

export default function InvoicesPage() {
  return (
    <AuthGuard>
      <InvoicesContent />
    </AuthGuard>
  );
}
