"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useApp } from "@/lib/store-supabase";
import type { Project, ProjectColor, ProjectStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { X } from "@/components/ui/icon";
import { PillSelect } from "@/components/ui/pill-select";
import { DEFAULT_PROJECT_COLOR, DEFAULT_PROJECT_ICON } from "@/lib/constants";
import { isOnline } from "@/lib/desktop";
import { uploadProjectLogo } from "@/lib/project-logo-client";
import { ProjectIconPicker } from "./ProjectIconPicker";
import { useProjectLogoUrl } from "./ProjectMark";
import { useLogoDraft } from "./use-logo-draft";
import { ProjectBillingSection } from "./ProjectBillingSection";
import { ClientNameField } from "./ClientSelector";
import { parseBudgetInput, parseRateInput } from "@/lib/rates";
import { getProjectClient, getProjectClientName } from "@/lib/clients";
import { parseBilledThrough, todayLocalDateString } from "@/lib/billed";
import { DialogFooter, Modal } from "@/components/ui/modal";

const PROJECT_STATUSES: { label: string; value: ProjectStatus }[] = [
  { label: "Active",     value: "active" },
  { label: "Paused",     value: "paused" },
  { label: "Completed",  value: "completed" },
  { label: "Archived",   value: "archived" },
];

export function EditProjectModal({
  open,
  project,
  onClose,
}: {
  open: boolean;
  project?: Project;
  onClose: () => void;
}) {
  const updateProject = useApp((s) => s.updateProject);
  const resolveProjectClientLink = useApp((s) => s.resolveProjectClientLink);
  const clients = useApp((s) => s.clients);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<ProjectColor>(DEFAULT_PROJECT_COLOR);
  const [icon, setIcon] = useState(DEFAULT_PROJECT_ICON);
  const [billable, setBillable] = useState(true);
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [budget, setBudget] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [billedThrough, setBilledThrough] = useState("");
  /** Linked client id at open — name edits rename this client in place. */
  const [linkedClientId, setLinkedClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const logo = useLogoDraft();
  const savedLogoUrl = useProjectLogoUrl(
    open && project && !logo.file && !logo.removed ? project.logoPath : null
  );
  const selectedClient = useMemo(
    () => getProjectClient({ clientId: linkedClientId }, clients),
    [clients, linkedClientId]
  );

  useEffect(() => {
    if (open && project) {
      setName(project.name);
      setDescription(project.description || "");
      setColor(project.color || DEFAULT_PROJECT_COLOR);
      setIcon(project.icon || DEFAULT_PROJECT_ICON);
      setBillable(project.billable);
      setStatus(project.status || "active");
      setBudget(project.budget?.toString() || "");
      setHourlyRate(project.hourlyRate != null && project.hourlyRate > 0 ? String(project.hourlyRate) : "");
      setBilledThrough(parseBilledThrough(project.billedThrough) ?? "");
      setLinkedClientId(project.clientId || null);
      // Snapshot name at open only — don't reset while typing if clients list updates.
      setClientName(getProjectClientName(project, useApp.getState().clients));
      setError(null);
      setIsSubmitting(false);
      logo.reset();
    }
  }, [open, project, logo.reset]);

  const handleSubmit = useCallback(async () => {
    if (!name.trim() || !project) return;

    const parsedRate = parseRateInput(hourlyRate);
    if (!parsedRate.ok) {
      setError(parsedRate.error);
      return;
    }
    const parsedBudget = parseBudgetInput(budget);
    if (!parsedBudget.ok) {
      setError(parsedBudget.error);
      return;
    }

    if ((logo.file || logo.removed) && !isOnline()) {
      setError("Connect to the internet to change the logo.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      // Rename linked client / create / clear — never a multi-client picker.
      const clientId = await resolveProjectClientLink({
        linkedClientId,
        clientName,
      });
      let logoPath: string | null | undefined;
      if (logo.file) {
        logoPath = await uploadProjectLogo(project.id, logo.file);
      } else if (logo.removed && project.logoPath) {
        logoPath = null;
      }
      await updateProject(project.id, {
        name: name.trim(),
        description: description.trim() || null,
        color,
        icon,
        billable,
        status,
        budget: parsedBudget.value,
        hourlyRate: parsedRate.value,
        billedThrough: parseBilledThrough(billedThrough),
        clientId,
        ...(logoPath !== undefined ? { logoPath } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save project");
    } finally {
      setIsSubmitting(false);
    }
  }, [name, project, updateProject, resolveProjectClientLink, onClose, description, color, icon, billable, status, budget, hourlyRate, billedThrough, linkedClientId, clientName, logo.file, logo.removed]);

  // Escape, the focus trap and scroll lock come from Modal; this only adds
  // the Cmd/Ctrl+Enter submit shortcut.

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void handleSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleSubmit]);

  if (!project) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={"Edit project"}
      className="flex max-w-[560px] flex-col p-0"
    >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-subtle">
          <h2 className="text-[13px] text-text-secondary font-medium">
            Edit project
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-text-faint hover:text-text-primary transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-3 px-4 pb-4 pt-4">
          {error && (
            <div className="text-red-500 text-sm bg-red-500/10 px-3 py-2 rounded-xs">
              {error}
            </div>
          )}
          <div className="flex items-start gap-4">
            <ProjectIconPicker
              icon={icon}
              color={color}
              logoPreviewUrl={logo.previewUrl ?? savedLogoUrl}
              logoError={logo.error}
              onChange={(newIcon, newColor) => { setIcon(newIcon); setColor(newColor); }}
              onLogoFile={logo.pick}
              onLogoClear={logo.clear}
            />
            <div className="flex flex-1 flex-col gap-2 pt-1">
              <input
                autoFocus
                className="w-full bg-transparent border-none outline-none text-[22px] font-semibold text-text-primary placeholder:text-text-faint leading-snug"
                placeholder="Project name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <textarea
                rows={2}
                className="w-full resize-none bg-transparent border-none outline-none text-[14px] text-text-secondary placeholder:text-text-muted leading-relaxed"
                placeholder="Add description..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <ProjectBillingSection
            billable={billable}
            onBillableChange={setBillable}
            hourlyRate={hourlyRate}
            onHourlyRateChange={setHourlyRate}
            budget={budget}
            onBudgetChange={setBudget}
            client={selectedClient}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] uppercase tracking-[0.04em] text-text-faint">
              Billed through
            </span>
            <input
              type="date"
              aria-label="Last date already invoiced on this project"
              className="h-9 rounded-control bg-surface-raised px-3 text-[14px] text-text-primary outline-none transition-colors focus:ring-2 focus:ring-accent/40"
              value={billedThrough}
              max={todayLocalDateString()}
              onChange={(e) => setBilledThrough(e.target.value)}
            />
            <span className="text-[12px] leading-relaxed text-text-muted">
              Sessions on or before this date are already invoiced. Leave empty if nothing has been billed yet.
            </span>
          </label>
        </div>

        <DialogFooter
          start={
            <>
            <PillSelect
              value={status}
              onChange={setStatus}
              options={PROJECT_STATUSES}
              icon={<span className="text-[12px]">Status</span>}
              label="Status"
            />
            <ClientNameField
              value={clientName}
              onChange={setClientName}
              placeholder={linkedClientId ? "Client name" : "Add client"}
            />
            </>
          }
        >
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void handleSubmit()}
              disabled={!name.trim()}
              loading={isSubmitting}
            >
              {isSubmitting ? "Saving..." : "Save changes"}
            </Button>
        </DialogFooter>
    </Modal>
  );
}
