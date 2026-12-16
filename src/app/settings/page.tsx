"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Lock,
  Timer,
  Palette,
  Briefcase,
  FolderOpen,
  Download,
  Gear,
  Trash,
  Plus,
  PencilSimple,
  At,
  Archive,
  ArrowClockwise,
  Eye,
  EyeSlash,
} from "@/components/ui/icon";
import { PetSprite } from "@/components/PetSprite";
import { setAnalog, useAnalog } from "@/lib/use-analog";
import { useApp } from "@/lib/store-supabase";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { panelClass } from "@/components/ui/system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AddProjectModal } from "@/components/AddProjectModal";
import { EditProjectModal } from "@/components/EditProjectModal";
import { PageLayout, PageHeader, PageContent } from "@/components/layout";
import { useNotification } from "@/components/ui/notification";
import { AuthGuard } from "@/components/AuthGuard";
import { getSupabaseClient } from "@/lib/supabase";
import { isDesktop, clearAppUsage, getAppVersion } from "@/lib/desktop";
import { announceDesktopUpdate, checkForDesktopUpdate } from "@/lib/updater";
import { ALARM_SOUNDS, GOOGLE_CALENDAR_ENABLED } from "@/lib/constants";
import type { Client, Project } from "@/lib/types";
import { ProjectMark } from "@/components/ProjectMark";

type SettingsTab = "profile" | "preferences" | "projects" | "clients" | "data" | "pet";

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function SettingsContent() {
  const analog = useAnalog();
  const router = useRouter();
  const { notify } = useNotification();
  
  // Tab control
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab") as SettingsTab;
      const allowed = ["profile", "preferences", "projects", "clients", "data"];
      if (isDesktop()) allowed.push("pet");
      if (tabParam && allowed.includes(tabParam)) {
        setActiveTab(tabParam);
      }
    }
  }, []);

  const { user: authUser, changePassword } = useAuth();
  // Google-only accounts have no password to change. Older users carry just
  // `provider`; newer ones list every linked provider in `providers`.
  const signInProviders: unknown[] =
    authUser?.app_metadata?.providers ?? [authUser?.app_metadata?.provider];
  const hasPassword = !authUser || signInProviders.includes("email");

  // Store variables
  const user = useApp((s) => s.user);
  const setUser = useApp((s) => s.setUser);
  const preferences = useApp((s) => s.preferences);
  const setPreferences = useApp((s) => s.setPreferences);
  const clients = useApp((s) => s.clients);
  const addClient = useApp((s) => s.addClient);
  const updateClient = useApp((s) => s.updateClient);
  const deleteClient = useApp((s) => s.deleteClient);
  const projects = useApp((s) => s.projects);
  const deleteProject = useApp((s) => s.deleteProject);
  const archiveProject = useApp((s) => s.archiveProject);
  const restoreProject = useApp((s) => s.restoreProject);
  const sessions = useApp((s) => s.sessions);
  const tasks = useApp((s) => s.tasks);

  // Profile forms
  const [displayName, setDisplayName] = useState(user?.name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Theme tracking
  const [currentTheme, setCurrentTheme] = useState<"light" | "dark">("dark");
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const syncTheme = () => {
        const theme = document.documentElement.dataset.theme;
        if (theme === "light" || theme === "dark") setCurrentTheme(theme);
      };
      syncTheme();
      const observer = new MutationObserver(syncTheme);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      setDesktopAvailable(isDesktop());
      void getAppVersion().then((version) => {
        if (version) setAppVersion(version);
      });
      return () => observer.disconnect();
    }
  }, []);

  // Update profile name form initial state on load
  useEffect(() => {
    if (user?.name) {
      setDisplayName(user.name);
    }
  }, [user]);

  // Projects local controllers
  const [openAddProject, setOpenAddProject] = useState(false);
  const [openEditProject, setOpenEditProject] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [deleteTargetProject, setDeleteTargetProject] = useState<Project | null>(null);
  const [projectDeleting, setProjectDeleting] = useState(false);

  // Clients local controllers
  const [openClientForm, setOpenClientForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | undefined>();
  const [clientName, setClientName] = useState("");
  const [clientHourlyRate, setClientHourlyRate] = useState<number>(0);
  const [clientCompany, setClientCompany] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientNotes, setClientNotes] = useState("");
  const [clientFormLoading, setClientFormLoading] = useState(false);
  const [deleteTargetClient, setDeleteTargetClient] = useState<Client | null>(null);
  const [clientDeleting, setClientDeleting] = useState(false);
  const [clearAppUsageOpen, setClearAppUsageOpen] = useState(false);
  const [clearAppUsagePending, setClearAppUsagePending] = useState(false);

  // ─── Theme Handler ─────────────────────────────────────────────────────────
  const handleThemeChange = (theme: "light" | "dark") => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("flowmate-theme", theme);
      setCurrentTheme(theme);
      // Dispatch sync event
      window.dispatchEvent(new Event("flowmate-theme-changed"));
      notify({
        title: "Theme updated",
        description: `Switched workspace theme to ${theme} mode.`,
        tone: "success",
      });
    }
  };

  // ─── Profile Update ────────────────────────────────────────────────────────
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      notify({
        title: "Validation error",
        description: "Display name cannot be empty.",
        tone: "warning",
      });
      return;
    }
    setProfileLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.updateUser({
        data: { name: displayName.trim() }
      });
      if (error) throw error;

      // Sync Zustand store
      setUser({
        name: displayName.trim(),
        email: user?.email,
      });

      notify({
        title: "Profile updated",
        description: "Display name was successfully updated.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Update failed",
        description: getErrorMessage(err, "Could not update profile."),
        tone: "warning",
      });
    } finally {
      setProfileLoading(false);
    }
  };

  // ─── Password Update ───────────────────────────────────────────────────────
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      notify({
        title: "Validation error",
        description: "Enter your current password.",
        tone: "warning",
      });
      return;
    }
    if (!newPassword) {
      notify({
        title: "Validation error",
        description: "Please enter a new password.",
        tone: "warning",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify({
        title: "Validation error",
        description: "New passwords do not match.",
        tone: "warning",
      });
      return;
    }
    setPasswordLoading(true);
    try {
      await changePassword(currentPassword, newPassword);

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      notify({
        title: "Password updated",
        description: "Your security credentials have been updated.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Update failed",
        description: getErrorMessage(err, "Could not reset password."),
        tone: "warning",
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  // ─── Client CRUD Handlers ──────────────────────────────────────────────────
  const handleOpenAddClient = () => {
    setEditingClient(undefined);
    setClientName("");
    setClientHourlyRate(0);
    setClientCompany("");
    setClientEmail("");
    setClientPhone("");
    setClientNotes("");
    setOpenClientForm(true);
  };

  const handleOpenEditClient = (c: Client) => {
    setEditingClient(c);
    setClientName(c.name);
    setClientHourlyRate(c.hourlyRate || 0);
    setClientCompany(c.company || "");
    setClientEmail(c.email || "");
    setClientPhone(c.phone || "");
    setClientNotes(c.notes || "");
    setOpenClientForm(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setClientFormLoading(true);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, {
          name: clientName.trim(),
          hourlyRate: Number(clientHourlyRate),
          company: clientCompany.trim() || undefined,
          email: clientEmail.trim() || undefined,
          phone: clientPhone.trim() || undefined,
          notes: clientNotes.trim() || undefined,
        });
        notify({
          title: "Client updated",
          description: `Successfully updated ${clientName}`,
          tone: "success",
        });
      } else {
        await addClient({
          name: clientName.trim(),
          hourlyRate: Number(clientHourlyRate),
          company: clientCompany.trim() || undefined,
          email: clientEmail.trim() || undefined,
          phone: clientPhone.trim() || undefined,
          notes: clientNotes.trim() || undefined,
        });
        notify({
          title: "Client created",
          description: `Successfully added ${clientName}`,
          tone: "success",
        });
      }
      setOpenClientForm(false);
    } catch (err) {
      notify({
        title: "Error saving client",
        description: getErrorMessage(err, "Failed to save client details."),
        tone: "warning",
      });
    } finally {
      setClientFormLoading(false);
    }
  };

  const handleDeleteClientConfirm = async () => {
    if (!deleteTargetClient) return;
    setClientDeleting(true);
    try {
      await deleteClient(deleteTargetClient.id);
      notify({
        title: "Client deleted",
        description: `Successfully removed client "${deleteTargetClient.name}".`,
        tone: "success",
      });
      setDeleteTargetClient(null);
    } catch (err) {
      notify({
        title: "Failed to delete client",
        description: getErrorMessage(err, "Make sure no active projects use this client first."),
        tone: "warning",
      });
    } finally {
      setClientDeleting(false);
    }
  };

  // ─── Project Handlers ──────────────────────────────────────────────────────
  const handleEditProject = (p: Project) => {
    setEditingProject(p);
    setOpenEditProject(true);
  };

  const handleDeleteProjectConfirm = async () => {
    if (!deleteTargetProject) return;
    setProjectDeleting(true);
    try {
      await deleteProject(deleteTargetProject.id);
      notify({
        title: "Project deleted",
        description: `Successfully removed project "${deleteTargetProject.name}".`,
        tone: "success",
      });
      setDeleteTargetProject(null);
    } catch (err) {
      notify({
        title: "Failed to delete project",
        description: getErrorMessage(err, "Could not complete project deletion."),
        tone: "warning",
      });
    } finally {
      setProjectDeleting(false);
    }
  };

  // ─── Data Actions ──────────────────────────────────────────────────────────
  const handleExportData = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        user: { name: user?.name, email: user?.email },
        clients,
        projects,
        tasks,
        sessions,
        preferences,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `flowmate-backup-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      notify({
        title: "Data exported",
        description: "Workspace configuration backup downloaded successfully.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Export failed",
        description: getErrorMessage(err, "Could not generate download package."),
        tone: "warning",
      });
    }
  };

  const handleResetCache = () => {
    if (typeof window !== "undefined") {
      // Through the persist API: it also drops a store write still waiting to
      // be flushed, which would otherwise put the cache straight back.
      useApp.persist.clearStorage();
      window.localStorage.removeItem("flowmate-supabase-session-store");
      notify({
        title: "Cache cleared",
        description: "Local data store was reset. Reloading session...",
        tone: "info",
      });
      window.setTimeout(() => {
        window.location.reload();
      }, 1000);
    }
  };

  const handleCheckForUpdates = async () => {
    if (!desktopAvailable || updateChecking) return;
    setUpdateChecking(true);
    try {
      const update = await checkForDesktopUpdate();
      if (update) {
        announceDesktopUpdate(update);
      } else {
        notify({
          title: "You're up to date",
          description: appVersion
            ? `This install is ${appVersion}. No newer version is available.`
            : "No newer version is available right now.",
          tone: "success",
        });
      }
    } finally {
      setUpdateChecking(false);
    }
  };

  // ─── Tabs List ─────────────────────────────────────────────────────────────
  const TABS = [
    { id: "profile" as SettingsTab, label: "Profile", Icon: User },
    { id: "preferences" as SettingsTab, label: "Timer & Theme", Icon: Timer },
    { id: "projects" as SettingsTab, label: "Projects", Icon: FolderOpen },
    { id: "clients" as SettingsTab, label: "Clients", Icon: Briefcase },
    { id: "data" as SettingsTab, label: "Data Management", Icon: Download },
    // Mascot & Pet settings only apply to the Tauri desktop app.
    ...(desktopAvailable
      ? [{ id: "pet" as SettingsTab, label: "Mascot & Pet", Icon: Palette }]
      : []),
  ];

  return (
    <PageLayout>
      <PageHeader
        title="Settings"
        subtitle="Manage display credentials, default timer intervals, client pricing rates, and backups."
      />

      <PageContent>
        <div className="grid grid-cols-1 gap-xl lg:grid-cols-[240px_1fr] items-start mt-md">
          
          {/* Side Nav (Desktop tabs) */}
          <aside 
            className="flex flex-row overflow-x-auto lg:flex-col gap-sm pb-md lg:pb-0 border-b border-border-subtle lg:border-b-0 lg:border-r lg:pr-md scrollbar-hide shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {TABS.map((tab) => {
              const Icon = tab.Icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[14px] font-medium transition duration-fast lg:min-h-0",
                    isActive
                      ? "bg-surface-mid text-text-primary"
                      : "text-text-muted hover:text-text-primary hover:bg-surface-raised/40"
                  )}
                >
                  <Icon size={16} className={isActive ? "text-accent" : "text-text-faint"} />
                  {tab.label}
                </button>
              );
            })}
          </aside>

          {/* Settings Section Panel */}
          <div className="flex-1 min-w-0">
            {/* ─── Profile Tab ─── */}
            {activeTab === "profile" && (
              <div className="flex flex-col gap-lg animate-fade-up">
                {/* Account Details */}
                <section className={panelClass()}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Account details</h2>
                  <p className="text-[13px] text-text-muted mb-lg">Update your user identity and view current credentials.</p>
                  
                  <form onSubmit={handleUpdateProfile} className="flex flex-col gap-md max-w-md">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="displayName" className="text-[12px] font-semibold text-text-secondary">Display Name</label>
                      <Input
                        id="displayName"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="John Doe"
                        className="bg-surface-mid border-border-subtle"
                        disabled={profileLoading}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="email" className="text-[12px] font-semibold text-text-secondary">Email address</label>
                      <div className="relative">
                        <At size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint pointer-events-none" />
                        <Input
                          id="email"
                          type="email"
                          value={user?.email || ""}
                          className="bg-surface border-border-subtle/50 pl-9 text-text-faint cursor-not-allowed opacity-75"
                          readOnly
                          disabled
                        />
                      </div>
                      <p className="text-[11px] text-text-faint">Your email is managed via Supabase credentials and is read-only.</p>
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-fit mt-sm" disabled={profileLoading}>
                      {profileLoading ? "Saving details..." : "Save details"}
                    </Button>
                  </form>
                </section>

                {/* Password Update */}
                <section className={panelClass()}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Update password</h2>
                  {!hasPassword ? (
                  <p className="text-[13px] text-text-muted max-w-md">
                    You sign in with Google, so there is no Kettles password to change.
                  </p>
                  ) : (
                  <>
                  <p className="text-[13px] text-text-muted mb-lg">Enter your current password to set a new one.</p>

                  <form onSubmit={handleUpdatePassword} className="flex flex-col gap-md max-w-md">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="currentPassword" className="text-[12px] font-semibold text-text-secondary">Current Password</label>
                      <div className="relative">
                        <Input
                          id="currentPassword"
                          type={showCurrentPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-surface-mid border-border-subtle pr-9"
                          disabled={passwordLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword((p) => !p)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                        >
                          {showCurrentPassword ? <EyeSlash size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="newPassword" className="text-[12px] font-semibold text-text-secondary">New Password</label>
                      <div className="relative">
                        <Input
                          id="newPassword"
                          type={showNewPassword ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-surface-mid border-border-subtle pr-9"
                          disabled={passwordLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((p) => !p)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                        >
                          {showNewPassword ? <EyeSlash size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="confirmPassword" className="text-[12px] font-semibold text-text-secondary">Confirm New Password</label>
                      <div className="relative">
                        <Input
                          id="confirmPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-surface-mid border-border-subtle pr-9"
                          disabled={passwordLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((p) => !p)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                        >
                          {showConfirmPassword ? <EyeSlash size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-fit mt-sm" disabled={passwordLoading}>
                      {passwordLoading ? "Updating..." : "Update password"}
                    </Button>
                  </form>
                  </>
                  )}
                </section>

                {!GOOGLE_CALENDAR_ENABLED && (
                <section className={panelClass()}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Google Calendar</h2>
                  <p className="text-[13px] text-text-muted max-w-md">
                    Calendar overlay is paused. It needs extra Google access we cannot request until
                    brand verification finishes. Sign in with Google on the login page is separate
                    and still available.
                  </p>
                </section>
                )}
              </div>
            )}

            {/* ─── Preferences Tab ─── */}
            {activeTab === "preferences" && (
              <div className="flex flex-col gap-lg animate-fade-up">
                
                <section aria-labelledby="display-heading" className={panelClass()}>
                  <h2 id="display-heading" className="mb-lg text-[17px] font-semibold tracking-[-0.012em] text-text-primary">Display</h2>
                  <div className="grid items-stretch gap-xl xl:grid-cols-[minmax(0,1fr)_minmax(180px,240px)]">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-md">
                        <label id="analog-label" htmlFor="analog-display" className="cursor-pointer text-[14px] font-semibold text-text-primary">
                          Analog display
                        </label>
                        <button
                          id="analog-display"
                          type="button"
                          role="switch"
                          aria-checked={analog}
                          aria-labelledby="analog-label"
                          aria-describedby="analog-help"
                          onClick={() => setAnalog(!analog)}
                          className={cn(
                            "focus-ring flex h-8 min-w-[64px] shrink-0 items-center justify-between gap-1.5 rounded-control border px-2 text-[12px] font-semibold",
                            analog ? "border-accent bg-accent text-[var(--on-accent)]" : "border-border bg-surface-raised text-text-muted"
                          )}
                        >
                          <span aria-hidden="true" className={cn("h-3 w-3 rounded-full border border-current", analog && "order-last bg-current")} />
                          <span aria-hidden="true">{analog ? "On" : "Off"}</span>
                        </button>
                      </div>
                      <p id="analog-help" className="mt-1 text-[13px] text-text-muted">One color, like a timer screen. Works with light and dark.</p>
                      <div className="mt-md flex flex-wrap items-center justify-between gap-sm border-t border-border-subtle pt-md">
                        <span id="color-theme-label" className="text-[13px] font-medium text-text-secondary">Color theme</span>
                        <div role="group" aria-labelledby="color-theme-label" className="inline-flex rounded-control border border-border">
                          {(["light", "dark"] as const).map((theme) => (
                            <button
                              key={theme}
                              type="button"
                              aria-label={theme === "light" ? "Light Mode" : "Dark Mode"}
                              aria-pressed={currentTheme === theme}
                              onClick={() => handleThemeChange(theme)}
                              className={cn(
                                "focus-ring relative h-8 min-w-[64px] px-3 text-[12px] font-semibold capitalize first:rounded-l-control last:rounded-r-control focus-visible:z-10",
                                currentTheme === theme ? "bg-accent text-[var(--on-accent)]" : "text-text-muted hover:bg-surface-mid"
                              )}
                            >
                              {theme}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <figure
                      aria-label="Analog timer preview"
                      data-analog-preview
                      className="flex min-h-[120px] flex-col justify-between gap-md border border-[var(--lcd-preview-border)] bg-[var(--lcd-screen)] p-md font-mono text-[var(--lcd-ink)]"
                    >
                      <figcaption className="flex items-center justify-between gap-sm text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-4 w-4 bg-current" style={{ mask: "url(/images/kettlesicon-ink.svg) center / contain no-repeat" }} />
                          Analog preview
                        </span>
                        <span>{currentTheme === "dark" ? "Night" : "Day"}</span>
                      </figcaption>
                      <span aria-hidden="true" className="border-t border-current pt-sm text-[30px] font-medium leading-none tabular-nums">00:08:42</span>
                    </figure>
                  </div>
                </section>

                {/* Desktop Native Preferences */}
                <section className={panelClass()}>
                  <div className="flex flex-col gap-1 mb-lg sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Desktop Timer Protection</h2>
                      <p className="text-[13px] text-text-muted">Control native desktop safety behavior for active tracking sessions.</p>
                    </div>
                    <Badge variant={desktopAvailable ? "success" : "raised"}>
                      {desktopAvailable ? "Desktop active" : "Desktop only"}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-md max-w-xl">
                    <div className="flex items-start gap-3 rounded-lg border border-border-subtle bg-surface p-md">
                      <Checkbox
                        id="autoPauseOnIdleEnabled"
                        checked={preferences?.autoPauseOnIdleEnabled !== false}
                        onChange={(val) => setPreferences({ autoPauseOnIdleEnabled: val })}
                      />
                      <div
                        className="flex flex-col gap-0.5 select-none"
                        onClick={() =>
                          setPreferences({
                            autoPauseOnIdleEnabled: !(preferences?.autoPauseOnIdleEnabled !== false),
                          })
                        }
                      >
                        <label htmlFor="autoPauseOnIdleEnabled" className="text-[13px] font-semibold text-text-primary cursor-pointer">
                          Auto-pause timer after 5 minutes idle
                        </label>
                        <p className="text-[12px] text-text-muted">
                          When Flowmate Desktop detects no system input for 5 minutes, the running session pauses and Windows shows &quot;Timer Paused&quot;.
                        </p>
                      </div>
                    </div>

                    {!desktopAvailable && (
                      <p className="text-[12px] text-text-faint">
                        This setting is saved here, but only the Tauri desktop app can read system idle time or send native Windows notifications.
                      </p>
                    )}
                  </div>
                </section>

                <section className={panelClass()}>
                  <div className="flex flex-col gap-1 mb-lg sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">App updates</h2>
                      <p className="text-[13px] text-text-muted">
                        Check GitHub Releases for a newer desktop build. Installing closes Kettles and reopens it.
                      </p>
                    </div>
                    <Badge variant={desktopAvailable ? "success" : "raised"}>
                      {desktopAvailable ? "Desktop active" : "Desktop only"}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-md max-w-xl">
                    <p className="text-[13px] text-text-secondary">
                      {appVersion ? `Installed version ${appVersion}` : "Version is shown in the desktop app."}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-fit"
                      disabled={!desktopAvailable || updateChecking}
                      onClick={() => void handleCheckForUpdates()}
                    >
                      <ArrowClockwise size={14} />
                      {updateChecking ? "Checking…" : "Check for updates"}
                    </Button>
                    {!desktopAvailable && (
                      <p className="text-[12px] text-text-faint">
                        Updates apply to the Windows app. The tray menu also has Check for Updates.
                      </p>
                    )}
                  </div>
                </section>

                <section className={panelClass()}>
                  <div className="flex flex-col gap-1 mb-lg sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Personal app activity</h2>
                      <p className="text-[13px] text-text-muted">See which apps were focused while a timer was running. A browser can include the site. Stored only on this PC.</p>
                    </div>
                    <Badge variant={desktopAvailable ? "success" : "raised"}>
                      {desktopAvailable ? "Desktop active" : "Desktop only"}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-md max-w-xl">
                    <div className="flex items-start gap-3 rounded-lg border border-border-subtle bg-surface p-md">
                      <Checkbox
                        id="appUsageTrackingEnabled"
                        checked={preferences?.appUsageTrackingEnabled === true}
                        onChange={(val) => setPreferences({ appUsageTrackingEnabled: val })}
                      />
                      <div
                        className="flex flex-col gap-0.5 select-none"
                        onClick={() =>
                          setPreferences({
                            appUsageTrackingEnabled: !(preferences?.appUsageTrackingEnabled === true),
                          })
                        }
                      >
                        <label htmlFor="appUsageTrackingEnabled" className="text-[13px] font-semibold text-text-primary cursor-pointer">
                          Record focused app while a timer is running
                        </label>
                        <p className="text-[12px] text-text-muted">
                          Saves the application name, for example VS Code or Chrome. Window titles stay off this record. Never billed and never included in shared reports.
                        </p>
                      </div>
                    </div>

                    <div className={`flex items-start gap-3 rounded-lg border border-border-subtle bg-surface p-md ${preferences?.appUsageTrackingEnabled === true ? "" : "opacity-60"}`}>
                      <Checkbox
                        id="browserSiteTrackingEnabled"
                        checked={preferences?.browserSiteTrackingEnabled === true}
                        disabled={preferences?.appUsageTrackingEnabled !== true}
                        onChange={(val) => setPreferences({ browserSiteTrackingEnabled: val })}
                      />
                      <div
                        className="flex flex-col gap-0.5 select-none"
                        onClick={() => {
                          if (preferences?.appUsageTrackingEnabled !== true) return;
                          setPreferences({
                            browserSiteTrackingEnabled: !(preferences?.browserSiteTrackingEnabled === true),
                          });
                        }}
                      >
                        <label htmlFor="browserSiteTrackingEnabled" className="text-[13px] font-semibold text-text-primary cursor-pointer">
                          Include the website while a browser is focused
                        </label>
                        <p className="text-[12px] text-text-muted">
                          The Kettles companion extension sends the hostname, for example github.com. Page addresses and titles stay in the browser. Turn on Share the open site in the extension.
                        </p>
                      </div>
                    </div>

                    {desktopAvailable && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        className="self-start"
                        onClick={() => setClearAppUsageOpen(true)}
                      >
                        Clear local history
                      </Button>
                    )}

                    {!desktopAvailable && (
                      <p className="text-[12px] text-text-faint">
                        This setting is saved here, but only the Tauri desktop app can record which app is focused.
                      </p>
                    )}
                  </div>
                </section>

                {/* Focus Timer Preferences */}
                <section className={panelClass()}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Focus & Timer Intervals</h2>
                  <p className="text-[13px] text-text-muted mb-lg">Define how your Pomodoro sessions and break alerts are preset.</p>
                  
                  <div className="flex flex-col gap-xl max-w-md">
                    {/* Default Duration */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[12px] font-semibold text-text-secondary">Default Focus Session Duration</label>
                      <select
                        value={preferences?.defaultFocusDuration ?? 0}
                        onChange={(e) => setPreferences({ defaultFocusDuration: Number(e.target.value) })}
                        className="flex w-full h-9 rounded-lg bg-surface-mid border border-border-subtle px-3 text-[14px] text-text-primary outline-none focus:ring-2 focus:ring-accent/40"
                      >
                        <option value={0}>Open-ended (count up from zero)</option>
                        <option value={15}>15 Minutes</option>
                        <option value={25}>25 Minutes (Standard Pomodoro)</option>
                        <option value={30}>30 Minutes</option>
                        <option value={45}>45 Minutes</option>
                        <option value={60}>60 Minutes</option>
                      </select>
                      <p className="text-[11px] text-text-faint">
                        Used when a task has no estimate. Open-ended starts from 0:00, not a countdown.
                      </p>
                    </div>

                    {/* Weekly Target Hours */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[12px] font-semibold text-text-secondary">Weekly Target Hours</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={preferences?.weeklyTargetHours ?? 40}
                        onChange={(e) => {
                          const v = Math.round(Number(e.target.value));
                          if (Number.isFinite(v) && v >= 1 && v <= 100) {
                            setPreferences({ weeklyTargetHours: v });
                          }
                        }}
                        className="flex w-full h-9 rounded-lg bg-surface-mid border border-border-subtle px-3 text-[14px] text-text-primary outline-none focus:ring-2 focus:ring-accent/40"
                      />
                      <p className="text-[12px] text-text-muted">
                        Used by reports for utilization and weekly target progress.
                      </p>
                    </div>

                    {/* Completion Whistle Toggle */}
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id="whistleSoundEnabled"
                        checked={preferences?.whistleSoundEnabled !== false}
                        onChange={(val) => setPreferences({ whistleSoundEnabled: val })}
                      />
                      <div className="flex flex-col gap-0.5 select-none" onClick={() => setPreferences({ whistleSoundEnabled: !(preferences?.whistleSoundEnabled !== false) })}>
                        <label htmlFor="whistleSoundEnabled" className="text-[13px] font-semibold text-text-primary cursor-pointer">
                          Enable whistle alert sound
                        </label>
                        <p className="text-[12px] text-text-muted">
                          Play an audio sound effect when a focus duration completes.
                        </p>
                      </div>
                    </div>

                    {/* Alarm Sound Picker */}
                    <div className="flex flex-col gap-1.5" style={{ opacity: preferences?.whistleSoundEnabled === false ? 0.5 : 1 }}>
                      <label className="text-[12px] font-semibold text-text-secondary">Alarm Sound</label>
                      <select
                        value={preferences?.alarmSound || "kettle"}
                        onChange={(e) => setPreferences({ alarmSound: e.target.value })}
                        disabled={preferences?.whistleSoundEnabled === false}
                        className="flex w-full h-9 rounded-lg bg-surface-mid border border-border-subtle px-3 text-[14px] text-text-primary outline-none focus:ring-2 focus:ring-accent/40"
                      >
                        {ALARM_SOUNDS.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </div>

                    {/* Auto Start break Toggle */}
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id="autoBreakEnabled"
                        checked={!!preferences?.autoBreakEnabled}
                        onChange={(val) => setPreferences({ autoBreakEnabled: val })}
                      />
                      <div className="flex flex-col gap-0.5 select-none" onClick={() => setPreferences({ autoBreakEnabled: !preferences?.autoBreakEnabled })}>
                        <label htmlFor="autoBreakEnabled" className="text-[13px] font-semibold text-text-primary cursor-pointer">
                          Auto-start break sessions
                        </label>
                        <p className="text-[12px] text-text-muted">
                          Automatically start break timers immediately after a focus period ends.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* ─── Projects Tab ─── */}
            {activeTab === "projects" && (
              <div className="flex flex-col gap-lg animate-fade-up">
                <section className={panelClass()}>
                  <div className="flex items-center justify-between mb-lg">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Projects Workspace</h2>
                      <p className="text-[13px] text-text-muted">Review, archive, and manage active system projects.</p>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => setOpenAddProject(true)} className="gap-1.5">
                      <Plus size={14} /> New Project
                    </Button>
                  </div>

                  {projects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-xl bg-surface rounded-lg text-center gap-md border border-dashed border-border">
                      <FolderOpen size={32} className="text-text-faint" />
                      <div className="flex flex-col gap-1">
                        <p className="text-[14px] font-semibold text-text-primary">No projects configured</p>
                        <p className="text-[12px] text-text-muted max-w-[280px]">Add a workspace project to begin categorizing hourly sessions.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-hidden border border-border-subtle rounded-lg divide-y divide-border-subtle">
                      {projects.map((project) => {
                        const isArchived = project.archived || project.status === "archived";
                        const clientName = clients.find((c) => c.id === project.clientId)?.name;
                        return (
                          <div 
                            key={project.id}
                            className="flex items-center justify-between px-md py-sm hover:bg-surface-mid transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <ProjectMark project={project} size={24} />
                              <div className="flex flex-col">
                                <span className={cn("text-[14px] font-semibold text-text-primary", isArchived && "text-text-muted line-through")}>
                                  {project.name}
                                </span>
                                {clientName && <span className="text-[11px] text-text-muted">Client: {clientName}</span>}
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              {isArchived ? (
                                <>
                                  <Badge variant="raised">Archived</Badge>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => restoreProject(project.id)}
                                    title="Restore"
                                    className="text-success"
                                  >
                                    <ArrowClockwise size={14} />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => handleEditProject(project)}
                                    title="Edit"
                                  >
                                    <PencilSimple size={14} />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => archiveProject(project.id)}
                                    title="Archive"
                                  >
                                    <Archive size={14} />
                                  </Button>
                                </>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setDeleteTargetProject(project)}
                                title="Delete"
                                className="text-error"
                              >
                                <Trash size={14} />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ─── Clients Tab ─── */}
            {activeTab === "clients" && (
              <div className="flex flex-col gap-lg animate-fade-up">
                <section className={panelClass()}>
                  <div className="flex items-center justify-between mb-lg">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Clients & Billing</h2>
                      <p className="text-[13px] text-text-muted">Manage target client profiles, hourly rates, and communication accounts.</p>
                    </div>
                    <Button variant="primary" size="sm" onClick={handleOpenAddClient} className="gap-1.5">
                      <Plus size={14} /> New Client
                    </Button>
                  </div>

                  {clients.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-xl bg-surface rounded-lg text-center gap-md border border-dashed border-border">
                      <Briefcase size={32} className="text-text-faint" />
                      <div className="flex flex-col gap-1">
                        <p className="text-[14px] font-semibold text-text-primary">No client accounts saved</p>
                        <p className="text-[12px] text-text-muted max-w-[280px]">Add clients to set billable hourly rates for project workspaces.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-hidden border border-border-subtle rounded-lg divide-y divide-border-subtle">
                      {clients.map((client) => (
                        <div 
                          key={client.id}
                          className="flex items-center justify-between px-md py-sm hover:bg-surface-mid transition-colors"
                        >
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className="text-[14px] font-semibold text-text-primary">{client.name}</span>
                              {client.company && (
                                <span className="text-[11px] bg-surface-mid text-text-secondary px-1.5 py-0.5 rounded-xs">
                                  {client.company}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-[12px] text-text-muted">
                              <span>Rate: ${client.hourlyRate}/hr</span>
                              {client.email && <span>• {client.email}</span>}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => handleOpenEditClient(client)}
                              title="Edit Client"
                            >
                              <PencilSimple size={14} />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDeleteTargetClient(client)}
                              title="Delete Client"
                              className="text-error"
                            >
                              <Trash size={14} />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ─── Data Management Tab ─── */}
            {activeTab === "data" && (
              <div className="flex flex-col gap-lg animate-fade-up">
                {/* Export Details */}
                <section className={panelClass()}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Backup Workspace Data</h2>
                  <p className="text-[13px] text-text-muted mb-lg">Export your projects, logged Pomodoro sessions, tasks, and settings to a JSON file.</p>
                  
                  <div className="flex flex-col gap-md max-w-md">
                    <p className="text-[13px] leading-relaxed text-text-secondary">
                      This will download a complete representation of your workspace. Keep this backup secure since it contains client billing profiles, active email IDs, and project notes.
                    </p>
                    <Button variant="primary" size="sm" onClick={handleExportData} className="w-fit gap-2">
                      <Download size={14} /> Export Backup
                    </Button>
                  </div>
                </section>

                {/* Reset Workspace */}
                <section className={panelClass({ tone: "danger" })}>
                  <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-error mb-1">Clear Application Cache</h2>
                  <p className="text-[13px] text-text-muted mb-lg">Purge local state storage indices to solve syncing anomalies.</p>
                  
                  <div className="flex flex-col gap-md max-w-md">
                    <p className="text-[13px] leading-relaxed text-text-secondary">
                      Clearing store cache removes offline session cache stored in browser local storage. This will NOT delete tasks, clients, or projects on the Supabase database. The workspace state will re-sync cleanly upon application reload.
                    </p>
                    <Button variant="secondary" size="sm" onClick={handleResetCache} className="w-fit text-error border-error/20 hover:bg-error/10">
                      Clear Cache
                    </Button>
                  </div>
                </section>
              </div>
            )}

            {/* ─── Mascot & Pet Tab ─── */}
            {activeTab === "pet" && (() => {
              // Two mascots only. "sprite2" was an older sheet of the same
              // girl — fold it into "female"; anything else (incl. the retired
              // "custom") normalizes to the default male mascot.
              const rawMascot = preferences?.activeMascot;
              const activeMascot =
                rawMascot === "female" || rawMascot === "sprite2" ? "female" : "kettle";
              const animationFrequency = preferences?.mascotAnimationFrequency || "normal";
              const defaultAnimation = preferences?.mascotDefaultAnimation || "waiting";
              const petNotesIntegrationEnabled = !!preferences?.petNotesIntegrationEnabled;

              // Static first-frame previews cropped straight from each spritesheet.
              const MASCOTS: Array<{
                id: "kettle" | "female";
                name: string;
                tagline: string;
                description: string;
                sheet: string;
                cols: number;
                rows: number;
                cellW: number;
                cellH: number;
              }> = [
                {
                  id: "kettle",
                  name: "Male",
                  tagline: "Default",
                  description: "A friendly desk buddy who reads along while you focus, waves hello, and celebrates finished sessions.",
                  sheet: "/pet/assets/spritesheet.webp",
                  cols: 8, rows: 11, cellW: 192, cellH: 208,
                },
                {
                  id: "female",
                  name: "Female",
                  tagline: "Companion",
                  description: "A friendly desk companion who types while you focus, waves hello, and celebrates finished sessions.",
                  sheet: "/pet/assets/sprite-2-v2.clean.webp",
                  cols: 8, rows: 11, cellW: 192, cellH: 208,
                },
              ];

              return (
                <div className="flex flex-col gap-lg animate-fade-up">
                  {/* Reset Mascot Settings */}
                  <section className={panelClass({ padding: "md", className: "flex items-center justify-between gap-md" })}>
                    <div>
                      <p className="text-[14px] font-semibold text-text-primary">Reset to Defaults</p>
                      <p className="text-[12px] text-text-muted">Restore all mascot configuration back to the original Kettle defaults.</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setPreferences({
                        activeMascot: "kettle",
                        analogMascot: "cat",
                        mascotAnimationFrequency: "normal",
                        mascotDefaultAnimation: "waiting",
                      })}
                    >
                      <ArrowClockwise size={13} className="mr-1" /> Reset Mascot
                    </Button>
                  </section>

                  {analog && (
                    <section className={panelClass({ className: "flex items-center gap-lg" })}>
                      <PetSprite sheet="/pet/assets/analog-cat.png" className="shrink-0" style={{ width: 72, height: 78, backgroundSize: "800% 1100%", backgroundPosition: "0% 0%" }} />
                      <div className="min-w-0">
                        <label htmlFor="analog-mascot" className="mb-sm block text-[14px] font-semibold text-text-primary">Analog mascot</label>
                        <select id="analog-mascot" value={preferences?.analogMascot ?? "cat"}
                          onChange={(event) => setPreferences({ analogMascot: event.target.value === "usual" ? "usual" : "cat" })}
                          className="h-9 max-w-full rounded-control border border-border bg-surface px-3 text-[13px] text-text-primary focus-ring">
                          <option value="cat">Pixel cat</option>
                          <option value="usual">Use my usual mascot</option>
                        </select>
                      </div>
                    </section>
                  )}

                  {/* Mascot Selection */}
                  <section className={panelClass()}>
                    <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">{analog ? "Usual mascot" : "Mascot Selection"}</h2>
                    <p className="text-[13px] text-text-muted mb-lg">Pick who keeps you company on your desktop.</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-md max-w-2xl">
                      {MASCOTS.map((m) => {
                        const isSelected = activeMascot === m.id;
                        // Crop frame (row 0, col 0) out of the sheet at a fixed
                        // preview height, preserving the cell's aspect ratio.
                        const frameH = 88;
                        const frameW = Math.round((m.cellW / m.cellH) * frameH);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPreferences({ activeMascot: m.id })}
                            aria-pressed={isSelected}
                            aria-label={`${m.name} mascot${isSelected ? ", selected" : ""}`}
                            className={cn(
                              "relative flex flex-col gap-3 rounded-xl p-md text-left transition border-2",
                              isSelected
                                ? "border-accent bg-surface-mid ring-2 ring-accent/15"
                                : "border-border-subtle bg-surface hover:border-border"
                            )}
                          >
                            {isSelected && (
                              <span className="absolute top-2.5 right-2.5 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-[var(--on-accent)]">
                                Active
                              </span>
                            )}
                            <div className="h-28 w-full rounded-lg bg-base border border-border-subtle flex items-end justify-center overflow-hidden pb-2">
                              <PetSprite
                                sheet={m.sheet}
                                style={{
                                  width: frameW,
                                  height: frameH,
                                  backgroundRepeat: "no-repeat",
                                  backgroundSize: `${m.cols * 100}% ${m.rows * 100}%`,
                                  backgroundPosition: "0% 0%",
                                }}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-text-primary">{m.name}</span>
                              <span className="rounded-xs bg-surface-mid px-1.5 py-0.5 text-[10px] font-semibold text-text-muted">
                                {m.tagline}
                              </span>
                            </div>
                            <p className="text-[11px] text-text-muted">{m.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Mascot Animation */}
                  <section className={panelClass()}>
                    <h2 className="text-[17px] font-semibold tracking-[-0.012em] text-text-primary mb-1">Mascot Animation</h2>
                    <p className="text-[13px] text-text-muted mb-lg">Choose your mascot&apos;s resting pose and how lively it should be.</p>

                    <div className="flex flex-col gap-lg max-w-md">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="mascotDefaultAnimation" className="text-[12px] font-semibold text-text-secondary">Default Animation</label>
                        <select
                          id="mascotDefaultAnimation"
                          value={defaultAnimation}
                          onChange={(e) => setPreferences({ mascotDefaultAnimation: e.target.value })}
                          className="flex w-full h-9 rounded-lg bg-surface-mid border border-border-subtle px-3 text-[13px] text-text-primary outline-none focus:ring-2 focus:ring-accent/40"
                        >
                          <option value="waiting">Waiting (calm, default)</option>
                          <option value="idle">Standing idle</option>
                          <option value="working">Working</option>
                          <option value="review">Reviewing</option>
                          <option value="reading">Reading</option>
                          <option value="sitting">Sitting</option>
                        </select>
                        <p className="text-[12px] text-text-muted">
                          The pose your mascot rests in while nothing else is happening.
                        </p>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="mascotAnimationFrequency" className="text-[12px] font-semibold text-text-secondary">Animation Frequency</label>
                        <select
                          id="mascotAnimationFrequency"
                          value={animationFrequency}
                          onChange={(e) => setPreferences({ mascotAnimationFrequency: e.target.value as "off" | "calm" | "normal" | "lively" })}
                          className="flex w-full h-9 rounded-lg bg-surface-mid border border-border-subtle px-3 text-[13px] text-text-primary outline-none focus:ring-2 focus:ring-accent/40"
                        >
                          <option value="off">Off — only reacts to the timer and your mouse</option>
                          <option value="calm">Calm — a small gesture every few minutes</option>
                          <option value="normal">Normal — a gesture about once a minute</option>
                          <option value="lively">Lively — animates every ~25 seconds</option>
                        </select>
                        <p className="text-[12px] text-text-muted">
                          How often the mascot plays a spontaneous animation while at rest.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* Reminders moved to their own tool */}
                  <section className={panelClass({ padding: "md", className: "flex items-center justify-between gap-md" })}>
                    <div>
                      <p className="text-[14px] font-semibold text-text-primary">Reminders</p>
                      <p className="text-[12px] text-text-muted">
                        Break nudges and scheduled reminders now live in the dedicated Reminders tool — your mascot delivers them on desktop.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                      onClick={() => router.push("/reminders")}
                    >
                      Open Reminders
                    </Button>
                  </section>

                  {/* Notes / Scratchpad Integration */}
                  <section className={panelClass()}>
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id="petNotesIntegrationEnabled"
                        checked={petNotesIntegrationEnabled}
                        onChange={(val) => setPreferences({ petNotesIntegrationEnabled: val })}
                      />
                      <div className="flex flex-col gap-0.5 select-none" onClick={() => setPreferences({ petNotesIntegrationEnabled: !petNotesIntegrationEnabled })}>
                        <label htmlFor="petNotesIntegrationEnabled" className="text-[15px] font-semibold text-text-primary cursor-pointer">
                          Quick Notes Notepad
                        </label>
                        <p className="text-[12px] text-text-muted">
                          Right-click the mascot to open a notepad on your desktop. Notes save to the active focus session — or become a new task when nothing is running.
                        </p>
                      </div>
                    </div>
                  </section>
                </div>
              );
            })()}
          </div>
        </div>
      </PageContent>

      {/* ─── Client Modal Form ─── */}
      <Modal 
        open={openClientForm} 
        onClose={() => setOpenClientForm(false)} 
        title={editingClient ? "Edit Client Profile" : "Add New Client"}
      >
        <form onSubmit={handleSaveClient} className="flex flex-col gap-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientName" className="text-[12px] font-semibold text-text-secondary">Client Name *</label>
            <Input
              id="clientName"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Acme Corp"
              required
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientRate" className="text-[12px] font-semibold text-text-secondary">Hourly Rate ($) *</label>
            <Input
              id="clientRate"
              type="number"
              min="0"
              value={clientHourlyRate}
              onChange={(e) => setClientHourlyRate(Number(e.target.value))}
              placeholder="120"
              required
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientCompany" className="text-[12px] font-semibold text-text-secondary">Company Name</label>
            <Input
              id="clientCompany"
              type="text"
              value={clientCompany}
              onChange={(e) => setClientCompany(e.target.value)}
              placeholder="Acme Inc."
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientEmail" className="text-[12px] font-semibold text-text-secondary">Client Email</label>
            <Input
              id="clientEmail"
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="billing@acme.com"
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientPhone" className="text-[12px] font-semibold text-text-secondary">Client Phone</label>
            <Input
              id="clientPhone"
              type="tel"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="+1 (555) 123-4567"
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientNotes" className="text-[12px] font-semibold text-text-secondary">Billing Notes / Terms</label>
            <textarea
              id="clientNotes"
              value={clientNotes}
              onChange={(e) => setClientNotes(e.target.value)}
              placeholder="Net 30 terms, sends monthly invoices"
              className="flex w-full min-h-[72px] rounded-lg bg-surface-mid px-3 py-2 text-[14px] text-text-primary font-sans border-0 outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:bg-surface-raised transition resize-none"
              disabled={clientFormLoading}
            />
          </div>

          <div className="flex justify-end gap-sm mt-lg">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpenClientForm(false)} disabled={clientFormLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={clientFormLoading}>
              {clientFormLoading ? "Saving..." : editingClient ? "Update Client" : "Add Client"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ─── Add/Edit Project Modals ─── */}
      <AddProjectModal open={openAddProject} onClose={() => setOpenAddProject(false)} />
      <EditProjectModal
        open={openEditProject}
        project={editingProject}
        onClose={() => {
          setOpenEditProject(false);
          setEditingProject(undefined);
        }}
      />

      {/* ─── Project Delete Confirm ─── */}
      <ConfirmDialog
        open={deleteTargetProject !== null}
        title="Delete Project?"
        description={`"${deleteTargetProject?.name || "This project"}" and all of its tasks will be deleted. Time already logged is kept but no longer linked to a project. This can't be undone.`}
        pending={projectDeleting}
        onClose={() => setDeleteTargetProject(null)}
        onConfirm={handleDeleteProjectConfirm}
      />

      {/* ─── Client Delete Confirm ─── */}
      <ConfirmDialog
        open={deleteTargetClient !== null}
        title="Delete Client Profile?"
        description={`This will permanently delete the client "${deleteTargetClient?.name || "this client"}". Projects and tasks linking to this client will lose billing metrics.`}
        pending={clientDeleting}
        onClose={() => setDeleteTargetClient(null)}
        onConfirm={handleDeleteClientConfirm}
      />

      <ConfirmDialog
        open={clearAppUsageOpen}
        title="Clear app activity history?"
        description="This deletes the local record of which apps were focused during timed sessions on this PC. It does not change billed time."
        confirmLabel="Clear history"
        pendingLabel="Clearing..."
        pending={clearAppUsagePending}
        onClose={() => setClearAppUsageOpen(false)}
        onConfirm={async () => {
          setClearAppUsagePending(true);
          try {
            await clearAppUsage();
            setClearAppUsageOpen(false);
            notify({
              title: "App activity cleared",
              description: "Local app activity history was deleted on this PC.",
              tone: "success",
            });
          } catch (error) {
            notify({
              title: "Could not clear history",
              description: getErrorMessage(error, "Could not clear app activity history."),
              tone: "error",
            });
          } finally {
            setClearAppUsagePending(false);
          }
        }}
      />
    </PageLayout>
  );
}

export default function SettingsPage() {
  return (
    <AuthGuard>
      <SettingsContent />
    </AuthGuard>
  );
}
