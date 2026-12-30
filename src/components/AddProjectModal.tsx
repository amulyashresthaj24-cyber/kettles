"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useApp } from "@/lib/store-supabase";
import type { ProjectColor, ProjectStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { X } from "@/components/ui/icon";
import { PillSelect } from "@/components/ui/pill-select";
import { DEFAULT_PROJECT_COLOR, DEFAULT_PROJECT_ICON } from "@/lib/constants";
import { isOnline } from "@/lib/desktop";
import { uploadProjectLogo } from "@/lib/project-logo-client";
import { ProjectIconPicker } from "./ProjectIconPicker";
import { useLogoDraft } from "./use-logo-draft";
import { ProjectBillingSection } from "./ProjectBillingSection";
import { ClientNameField } from "./ClientSelector";
import { parseBudgetInput, parseRateInput } from "@/lib/rates";
import { findClientByNormalizedName } from "@/lib/clients";
import { DialogFooter, Modal } from "@/components/ui/modal";

const PROJECT_STATUSES: { label: string; value: ProjectStatus }[] = [
  { label: "Active",     value: "active" },
  { label: "Paused",     value: "paused" },
  { label: "Completed",  value: "completed" },
  { label: "Archived",   value: "archived" },
];

export function AddProjectModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const addProject = useApp((s) => s.addProject);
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
  const [clientName, setClientName] = useState("");
  const selectedClient = useMemo(
    () => findClientByNormalizedName(clients, clientName),
    [clients, clientName]
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const logo = useLogoDraft();

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setColor(DEFAULT_PROJECT_COLOR);
      setIcon(DEFAULT_PROJECT_ICON);
      setBillable(true);
      setStatus("active");
      setBudget("");
      setHourlyRate("");
      setClientName("");
      setError(null);
      setCreatedId(null);
      logo.reset();
    }
  }, [open, logo.reset]);

  const handleSubmit = useCallback(async () => {
    if (!name.trim()) return;

    if (billable && !clientName.trim()) {
      setError("Add a client for a billable project, or mark it internal.");
      return;
    }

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

    if (logo.file && !isOnline()) {
      setError("Connect to the internet to add a logo.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const fields = {
      name: name.trim(),
      description: description.trim() || null,
      color,
      icon,
      billable,
      status,
      budget: parsedBudget.value,
      hourlyRate: parsedRate.value,
    };

    let id = createdId;
    try {
      const clientId = await resolveProjectClientLink({ clientName });
      // null clears a client chosen on the first submit. Omitting the key
      // would leave that client on the project after a logo-retry save.
      const payload = { ...fields, clientId: clientId ?? null };
      if (!id) {
        const created = await addProject(payload);
        id = created.id;
        setCreatedId(id);
      } else {
        await updateProject(id, payload);
      }
      if (logo.file && id) {
        try {
          const logoPath = await uploadProjectLogo(id, logo.file);
          await updateProject(id, { logoPath });
        } catch (err) {
          const detail = err instanceof Error ? err.message : "Could not upload the logo.";
          setError(`${detail} The project was saved.`);
          return;
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setIsSubmitting(false);
    }
  }, [name, description, color, icon, billable, status, budget, hourlyRate, clientName, addProject, updateProject, resolveProjectClientLink, onClose, logo.file, createdId]);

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


  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={"New project"}
      className="flex max-w-[560px] flex-col p-0"
    >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-subtle">
          <h2 className="text-[13px] text-text-secondary font-medium">
            New project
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
              logoPreviewUrl={logo.previewUrl}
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
            <ClientNameField value={clientName} onChange={setClientName} />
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
              {isSubmitting ? "Creating..." : "Create project"}
            </Button>
        </DialogFooter>
    </Modal>
  );
}
