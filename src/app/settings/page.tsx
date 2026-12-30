"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  ArrowClockwise,
  Briefcase,
  CheckCircle,
  Download,
  Eye,
  EyeSlash,
  FolderOpen,
  Monitor,
  Palette,
  PencilSimple,
  Sun,
  Timer,
  Trash,
  type PhosphorIcon,
} from "@/components/ui/icon";
import { PetSprite } from "@/components/PetSprite";
import { Digits } from "@/components/lcd/parts";
import { setAnalog, setStill, useAnalog, useStill } from "@/lib/use-analog";
import { toLocalDateString } from "@/lib/billed";
import { accountDisplayName } from "@/lib/format";
import { findClientByNormalizedName } from "@/lib/clients";
import { parseRateInput } from "@/lib/rates";
import { useApp } from "@/lib/store-supabase";
import { preferencesSavedBeforeLocalReset } from "@/lib/local-cache-reset";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AddProjectModal } from "@/components/AddProjectModal";
import { EditProjectModal } from "@/components/EditProjectModal";
import { PageLayout, PageHeader, PageContent } from "@/components/layout";
import { useNotification } from "@/components/ui/notification";
import { AuthGuard } from "@/components/AuthGuard";
import { KettleLoader } from "@/components/KettleLoader";
import { getSupabaseClient } from "@/lib/supabase";
import { isDesktop, clearAppUsage, getAppVersion, invoke } from "@/lib/desktop";
import { describeFailedShortcuts } from "@/lib/shortcuts";
import { announceDesktopUpdate, checkForDesktopUpdate } from "@/lib/updater";
import { ALARM_SOUNDS, GOOGLE_CALENDAR_ENABLED } from "@/lib/constants";
import type { Client, Project } from "@/lib/types";
import { ProjectMark } from "@/components/ProjectMark";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { SkeletonRows } from "@/components/ui/skeleton";
import {
  backLabel,
  filterSettingsIndex,
  focusDurationLabel,
  groupSettingsRows,
  hrefForScreen,
  parentScreen,
  screenFromTab,
  SCREEN_TITLES,
  type SettingsIndexRow,
  type SettingsScreen,
} from "@/lib/settings-nav";
import {
  AccountRow,
  ActionRow,
  DrillRow,
  NavRow,
  SegmentedRow,
  SelectRow,
  SettingsColumn,
  SettingsDetailHeader,
  SettingsGroup,
  SettingsSearch,
  SettingsSection,
  StackField,
  SwitchRow,
  TextRow,
  ValueRow,
  type TileTone,
} from "@/components/settings/grouped";

const ROW_VISUAL: Record<SettingsIndexRow["screen"], { tone: TileTone; Icon: PhosphorIcon }> = {
  display: { tone: "accent", Icon: Sun },
  timer: { tone: "warning", Icon: Timer },
  desktop: { tone: "info", Icon: Monitor },
  pet: { tone: "success", Icon: Palette },
  projects: { tone: "accent", Icon: FolderOpen },
  clients: { tone: "success", Icon: Briefcase },
  data: { tone: "info", Icon: Download },
};

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function mascotChoice(value: string | undefined): "kettle" | "female" {
  return value === "female" || value === "sprite2" ? "female" : "kettle";
}

function SettingsContent() {
  const analog = useAnalog();
  const still = useStill();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { notify } = useNotification();
  const columnRef = useRef<HTMLDivElement>(null);
  const skipScroll = useRef(true);

  const requested = screenFromTab(searchParams.get("tab"));
  const [query, setQuery] = useState("");
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [desktopKnown, setDesktopKnown] = useState(false);
  const [failedShortcuts, setFailedShortcuts] = useState<string[]>([]);

  const screen: SettingsScreen =
    requested === "pet" && desktopKnown && !desktopAvailable ? "root" : requested;

  useEffect(() => {
    if (skipScroll.current) {
      skipScroll.current = false;
      return;
    }
    columnRef.current?.scrollIntoView({ block: "start" });
  }, [screen]);

  useEffect(() => {
    if (!desktopKnown) return;
    if (requested === "pet" && !desktopAvailable) {
      router.replace("/settings", { scroll: false });
    }
  }, [desktopKnown, desktopAvailable, requested, router]);

  const openScreen = (next: SettingsScreen) => {
    if (next === screen) return;
    router.push(hrefForScreen(next, searchParams.toString()), { scroll: false });
  };

  const { user: authUser, changePassword } = useAuth();
  // Google-only accounts have no password to change. Older users carry just
  // `provider`; newer ones list every linked provider in `providers`.
  const signInProviders: unknown[] =
    authUser?.app_metadata?.providers ?? [authUser?.app_metadata?.provider];
  const hasPassword = !authUser || signInProviders.includes("email");

  const user = useApp((s) => s.user);
  const setUser = useApp((s) => s.setUser);
  const saveProfile = useApp((s) => s.saveProfile);
  const preferences = useApp((s) => s.preferences);
  const setPreferences = useApp((s) => s.setPreferences);
  const clients = useApp((s) => s.clients);
  const addClient = useApp((s) => s.addClient);
  const updateClient = useApp((s) => s.updateClient);
  const deleteClient = useApp((s) => s.deleteClient);
  const projects = useApp((s) => s.projects);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);
  const profile = useApp((s) => s.profile);
  const savedName = accountDisplayName(user?.name, profile?.fullName);
  const deleteProject = useApp((s) => s.deleteProject);
  const archiveProject = useApp((s) => s.archiveProject);
  const restoreProject = useApp((s) => s.restoreProject);
  const [displayName, setDisplayName] = useState(savedName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [currentTheme, setCurrentTheme] = useState<"light" | "dark">("dark");
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      const theme = document.documentElement.dataset.theme;
      if (theme === "light" || theme === "dark") setCurrentTheme(theme);
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    setDesktopAvailable(isDesktop());
    setDesktopKnown(true);
    void getAppVersion().then((version) => {
      if (version) setAppVersion(version);
    });
    if (isDesktop()) {
      void invoke<string[]>("get_failed_shortcuts").then((failed) => {
        if (failed) setFailedShortcuts(failed);
      });
    }
    return () => observer.disconnect();
  }, []);

  const savedNameRef = useRef(savedName);
  useEffect(() => {
    setDisplayName((current) => (current.trim() === savedNameRef.current ? savedName : current));
    savedNameRef.current = savedName;
  }, [savedName]);

  const [openAddProject, setOpenAddProject] = useState(false);
  const [openEditProject, setOpenEditProject] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [deleteTargetProject, setDeleteTargetProject] = useState<Project | null>(null);
  const [projectDeleting, setProjectDeleting] = useState(false);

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

  const handleThemeChange = (theme: "light" | "dark") => {
    window.localStorage.setItem("flowmate-theme", theme);
    setCurrentTheme(theme);
    window.dispatchEvent(new Event("flowmate-theme-changed"));
    notify({
      title: "Theme updated",
      description: `Switched workspace theme to ${theme} mode.`,
      tone: "success",
    });
  };

  const handleUpdateProfile = async (event: React.FormEvent) => {
    event.preventDefault();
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
      // Profile first: Game Mode reads fullName, and a failed profile write
      // must leave the form dirty so Save stays available.
      const previousFullName = useApp.getState().profile?.fullName ?? user?.name ?? "";
      await saveProfile({ fullName: displayName.trim() });
      try {
        const supabase = getSupabaseClient();
        const { error } = await supabase.auth.updateUser({
          data: { name: displayName.trim() },
        });
        if (error) throw error;
      } catch (authError) {
        // Keep the profile and the signed-in name together. A saved profile
        // with a stale account name used to come back after a reload.
        try {
          await saveProfile({ fullName: previousFullName });
        } catch {
          // The form still compares against the signed-in name, so Save stays.
        }
        throw authError;
      }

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

  const handleUpdatePassword = async (event: React.FormEvent) => {
    event.preventDefault();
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

  const handleOpenEditClient = (client: Client) => {
    setEditingClient(client);
    setClientName(client.name);
    setClientHourlyRate(client.hourlyRate || 0);
    setClientCompany(client.company || "");
    setClientEmail(client.email || "");
    setClientPhone(client.phone || "");
    setClientNotes(client.notes || "");
    setOpenClientForm(true);
  };

  const handleSaveClient = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!clientName.trim()) return;
    const parsedRate = parseRateInput(String(clientHourlyRate));
    if (!parsedRate.ok) {
      notify({
        title: "Validation error",
        description: parsedRate.error,
        tone: "warning",
      });
      return;
    }
    const duplicate = findClientByNormalizedName(clients, clientName);
    if (duplicate && duplicate.id !== editingClient?.id) {
      notify({
        title: "Client already exists",
        description: `A client named "${duplicate.name}" is already saved.`,
        tone: "warning",
      });
      return;
    }
    setClientFormLoading(true);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, {
          name: clientName.trim(),
          hourlyRate: parsedRate.value ?? 0,
          company: clientCompany.trim() || null,
          email: clientEmail.trim() || null,
          phone: clientPhone.trim() || null,
          notes: clientNotes.trim() || null,
        });
        notify({
          title: "Client updated",
          description: `Successfully updated ${clientName}`,
          tone: "success",
        });
      } else {
        await addClient({
          name: clientName.trim(),
          hourlyRate: parsedRate.value ?? 0,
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

  const handleEditProject = (project: Project) => {
    setEditingProject(project);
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

  const handleExportData = () => {
    if (!useApp.getState().initialLoadComplete) {
      const failed = !!useApp.getState().initialLoadError;
      notify({
        title: failed ? "Workspace didn't load" : "Workspace still loading",
        description: failed
          ? "Retry the workspace load, then export again."
          : "Wait until your tasks and hours finish loading, then export again.",
        tone: "warning",
      });
      return;
    }
    try {
      const snapshot = useApp.getState();
      const payload = {
        exportedAt: new Date().toISOString(),
        user: { name: savedName, email: user?.email },
        clients: snapshot.clients,
        projects: snapshot.projects,
        tasks: snapshot.tasks,
        sessions: snapshot.sessions,
        preferences: snapshot.preferences,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `flowmate-backup-${toLocalDateString(new Date())}.json`;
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

  const handleResetCache = async () => {
    // The persisted store holds preferences. Wiping it before they reach the
    // server drops a setting changed in the last moment, and the reload then
    // restores the older server copy.
    const saved = await preferencesSavedBeforeLocalReset(
      () => useApp.getState().flushPreferences(),
      () => useApp.getState().preferencesDirty
    );
    if (!saved) {
      notify({
        title: "Could not clear the cache",
        description: "Could not save settings. Try again.",
        tone: "warning",
      });
      return;
    }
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
  };

  const handleCheckForUpdates = async () => {
    if (!desktopAvailable || updateChecking) return;
    setUpdateChecking(true);
    try {
      const result = await checkForDesktopUpdate();
      if (result.kind === "available") {
        announceDesktopUpdate(result.update);
      } else if (result.kind === "failed") {
        notify({
          title: "Could not check for updates",
          description: result.message,
          tone: "error",
        });
      } else if (result.kind === "unavailable") {
        notify({
          title: "Updates aren't available",
          description: "This build cannot check for desktop updates.",
          tone: "info",
        });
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

  const nameDirty = displayName.trim() !== savedName;
  const activeMascot = mascotChoice(preferences?.activeMascot);
  const filtered = filterSettingsIndex(query, { includeDesktop: desktopAvailable });
  const sections = groupSettingsRows(filtered.rows);
  const activeProjects = projects.filter((project) => !(project.archived || project.status === "archived"));
  const archivedProjects = projects.filter((project) => project.archived || project.status === "archived");

  const rowValue = (id: SettingsIndexRow["screen"]): string | undefined => {
    switch (id) {
      case "display":
        if (analog) return currentTheme === "dark" ? "Analog, Dark" : "Analog, Light";
        return currentTheme === "dark" ? "Dark" : "Light";
      case "timer":
        return focusDurationLabel(preferences?.defaultFocusDuration);
      case "desktop":
        return appVersion ?? undefined;
      case "pet":
        return activeMascot === "female" ? "Female" : "Male";
      case "projects":
        return String(projects.length);
      case "clients":
        return String(clients.length);
      default:
        return undefined;
    }
  };

  const passwordEye = (shown: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? `Hide ${label}` : `Show ${label}`}
      className="focus-ring -mr-1 rounded-md p-1 text-text-muted hover:text-text-primary"
    >
      {shown ? <EyeSlash size={16} /> : <Eye size={16} />}
    </button>
  );

  if (requested === "pet" && !desktopKnown) {
    return (
      <div className="flex h-40 items-center justify-center">
        <KettleLoader />
      </div>
    );
  }

  return (
    <PageLayout>
      <SettingsColumn>
        <div ref={columnRef}>
          {screen === "root" ? (
            <>
              <PageHeader title="Settings" />
              <PageContent className="mt-3xl">
                <SettingsSearch value={query} onChange={setQuery} />
                <div>
                  {filtered.account ? (
                    <SettingsGroup>
                      <AccountRow
                        name={savedName}
                        email={user?.email || ""}
                        onClick={() => openScreen("account")}
                      />
                    </SettingsGroup>
                  ) : null}
                  {sections.map((section) => (
                    <SettingsSection key={section.section} title={section.section}>
                      <SettingsGroup inset="icon">
                        {section.rows.map((row) => {
                          const visual = ROW_VISUAL[row.screen];
                          const Icon = visual.Icon;
                          return (
                            <NavRow
                              key={row.screen}
                              tone={visual.tone}
                              icon={<Icon size={16} weight="bold" />}
                              label={row.label}
                              value={rowValue(row.screen)}
                              onClick={() => openScreen(row.screen)}
                            />
                          );
                        })}
                      </SettingsGroup>
                    </SettingsSection>
                  ))}
                  {query.trim() && !filtered.account && filtered.rows.length === 0 ? (
                    <p className="px-4 py-10 text-center text-[13px] text-text-muted">No Results</p>
                  ) : null}
                </div>
              </PageContent>
            </>
          ) : (
            <PageContent>
              <SettingsDetailHeader
                title={SCREEN_TITLES[screen]}
                backLabel={backLabel(screen)}
                onBack={() => openScreen(parentScreen(screen))}
              />
              <div key={screen} className="animate-fade-up flex flex-col">
                {screen === "account" && (
                  <div className="flex flex-col gap-6">
                    <form onSubmit={handleUpdateProfile}>
                      <SettingsGroup footer="Email is tied to your sign-in and can't be changed here.">
                        <TextRow
                          id="displayName"
                          label="Name"
                          value={displayName}
                          onChange={setDisplayName}
                          autoComplete="name"
                          disabled={profileLoading}
                          placeholder="Your name"
                          trailing={
                            nameDirty ? (
                              <button
                                type="submit"
                                disabled={profileLoading}
                                className="shrink-0 text-[15px] font-medium text-accent disabled:opacity-40"
                              >
                                {profileLoading ? "Saving…" : "Save"}
                              </button>
                            ) : null
                          }
                        />
                        <ValueRow label="Email" value={user?.email || "—"} />
                      </SettingsGroup>
                    </form>
                    {hasPassword ? (
                      <SettingsSection>
                        <SettingsGroup>
                          <DrillRow label="Change password" onClick={() => openScreen("password")} />
                        </SettingsGroup>
                      </SettingsSection>
                    ) : (
                      <p className="px-4 pt-2 text-[13px] leading-snug text-text-muted">
                        You sign in with Google, so there is no Kettles password to change.
                      </p>
                    )}
                    {!GOOGLE_CALENDAR_ENABLED && (
                      <SettingsSection>
                        <SettingsGroup footer="Calendar overlay is paused until brand verification. Sign in with Google still works.">
                          <ValueRow label="Google Calendar" value="Paused" />
                        </SettingsGroup>
                      </SettingsSection>
                    )}
                  </div>
                )}

                {screen === "password" && hasPassword ? (
                  <form onSubmit={handleUpdatePassword} className="flex flex-col gap-6">
                    <SettingsGroup footer="Use your current password to set a new one.">
                      <StackField
                        id="currentPassword"
                        label="Current password"
                        type={showCurrentPassword ? "text" : "password"}
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={setCurrentPassword}
                        disabled={passwordLoading}
                        placeholder="Current password"
                        trailing={passwordEye(showCurrentPassword, () => setShowCurrentPassword((value) => !value), "current password")}
                      />
                      <StackField
                        id="newPassword"
                        label="New password"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={setNewPassword}
                        disabled={passwordLoading}
                        placeholder="New password"
                        trailing={passwordEye(showNewPassword, () => setShowNewPassword((value) => !value), "new password")}
                      />
                      <StackField
                        id="confirmPassword"
                        label="Confirm new password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={setConfirmPassword}
                        disabled={passwordLoading}
                        placeholder="Confirm new password"
                        trailing={passwordEye(showConfirmPassword, () => setShowConfirmPassword((value) => !value), "password confirmation")}
                      />
                    </SettingsGroup>
                    <SettingsGroup>
                      <ActionRow
                        type="submit"
                        label={passwordLoading ? "Updating…" : "Update password"}
                        disabled={passwordLoading}
                      />
                    </SettingsGroup>
                  </form>
                ) : screen === "password" ? (
                  <p className="px-1 text-[13px] leading-snug text-text-muted">
                    You sign in with Google, so there is no Kettles password to change.
                  </p>
                ) : null}

                {screen === "display" && (
                  <div className="flex flex-col gap-6">
                    {/* Not released yet. Still shown to anyone who has it on, so they can turn it off. */}
                    {(process.env.NODE_ENV === "development" || preferences?.gameModeEnabled) && (
                      <SettingsGroup footer="Show your character and wardrobe in navigation. Earn XP and gold from your work." footerId="game-mode-help">
                        <SwitchRow
                          id="game-mode"
                          labelId="game-mode-label"
                          label="Game Mode"
                          describedBy="game-mode-help"
                          checked={!!preferences?.gameModeEnabled}
                          onChange={(gameModeEnabled) => setPreferences({ gameModeEnabled })}
                        />
                      </SettingsGroup>
                    )}
                    <SettingsGroup
                      footer="One color, like a kitchen timer. The kettle heats up as you work. Works with light and dark."
                      footerId="analog-help"
                    >
                      <SwitchRow
                        id="analog-display"
                        labelId="analog-label"
                        label="Analog display"
                        describedBy="analog-help"
                        checked={analog}
                        onChange={(value) => setAnalog(value)}
                      />
                      {analog && (
                        <SwitchRow
                          id="analog-still"
                          label="Hold the kettle still"
                          checked={still}
                          onChange={(value) => setStill(value)}
                        />
                      )}
                    </SettingsGroup>
                    <SettingsGroup>
                      <SegmentedRow
                        label="Appearance"
                        value={currentTheme}
                        options={[
                          { value: "light", label: "Light" },
                          { value: "dark", label: "Dark" },
                        ]}
                        onChange={(value) => handleThemeChange(value === "light" ? "light" : "dark")}
                      />
                    </SettingsGroup>
                    <figure aria-label="Analog display preview" data-analog-preview className="lcd-preview">
                      <span aria-hidden className="lcd-preview-kettle" />
                      <figcaption>
                        <span>{analog ? "Analog is on" : "Preview"}, {currentTheme === "dark" ? "Night" : "Day"}</span>
                        <Digits value="00:08:42" />
                      </figcaption>
                    </figure>
                  </div>
                )}

                {screen === "timer" && (
                  <div className="flex flex-col gap-6">
                    <SettingsGroup footer="Used when a task has no estimate. Open-ended counts up from 0:00.">
                      <SelectRow
                        id="defaultFocusDuration"
                        label="Default focus"
                        value={String(preferences?.defaultFocusDuration ?? 0)}
                        onChange={(value) => setPreferences({ defaultFocusDuration: Number(value) })}
                      >
                        <option value="0">Open-ended</option>
                        <option value="15">15 min</option>
                        <option value="25">25 min</option>
                        <option value="30">30 min</option>
                        <option value="45">45 min</option>
                        <option value="60">60 min</option>
                      </SelectRow>
                    </SettingsGroup>
                    <SettingsGroup footer="Reports use this for utilization and weekly progress.">
                      <TextRow
                        id="weeklyTargetHours"
                        label="Weekly target"
                        type="number"
                        inputMode="numeric"
                        numeric
                        value={String(preferences?.weeklyTargetHours ?? 40)}
                        onChange={(raw) => {
                          const value = Math.round(Number(raw));
                          if (Number.isFinite(value) && value >= 1 && value <= 100) {
                            setPreferences({ weeklyTargetHours: value });
                          }
                        }}
                        trailing={<span className="text-[15px] text-text-muted">hr</span>}
                      />
                    </SettingsGroup>
                    <SettingsGroup footer="Plays when a focus session finishes.">
                      <SwitchRow
                        id="whistleSoundEnabled"
                        label="Whistle alert"
                        checked={preferences?.whistleSoundEnabled !== false}
                        onChange={(value) => setPreferences({ whistleSoundEnabled: value })}
                      />
                      <div className={cn(preferences?.whistleSoundEnabled === false && "opacity-50")}>
                        <SelectRow
                          id="alarmSound"
                          label="Alarm sound"
                          value={preferences?.alarmSound || "kettle"}
                          disabled={preferences?.whistleSoundEnabled === false}
                          onChange={(value) => setPreferences({ alarmSound: value })}
                        >
                          {ALARM_SOUNDS.map((sound) => (
                            <option key={sound.id} value={sound.id}>
                              {sound.label}
                            </option>
                          ))}
                        </SelectRow>
                      </div>
                    </SettingsGroup>
                    <SettingsGroup footer="When on, finished AI runs are saved as notes on the session. Idle pause still waits while a hooked agent is working.">
                      <SwitchRow
                        id="agentTrackingEnabled"
                        label="Track AI work"
                        checked={preferences?.agentTrackingEnabled !== false}
                        onChange={(value) => setPreferences({ agentTrackingEnabled: value })}
                      />
                    </SettingsGroup>
                  </div>
                )}

                {screen === "desktop" && (
                  <div className="flex flex-col gap-6">
                    <SettingsGroup footer="Pauses a running timer after 5 minutes without input. Only the desktop app can see idle time.">
                      <SwitchRow
                        id="autoPauseOnIdleEnabled"
                        label="Auto-pause when idle"
                        checked={preferences?.autoPauseOnIdleEnabled !== false}
                        onChange={(value) => setPreferences({ autoPauseOnIdleEnabled: value })}
                      />
                    </SettingsGroup>
                    <SettingsGroup footer="Saves the app name while a timer runs, not window titles. Include the open site only sends the hostname, such as github.com, and only when the companion extension has Share the open site on. Stays on this PC, is not billed, and never goes on a shared report.">
                      <SwitchRow
                        id="appUsageTrackingEnabled"
                        label="Record focused app"
                        checked={preferences?.appUsageTrackingEnabled === true}
                        onChange={(value) => setPreferences({ appUsageTrackingEnabled: value })}
                      />
                      <SwitchRow
                        id="browserSiteTrackingEnabled"
                        label="Include the open site"
                        checked={preferences?.browserSiteTrackingEnabled === true}
                        disabled={preferences?.appUsageTrackingEnabled !== true}
                        onChange={(value) => setPreferences({ browserSiteTrackingEnabled: value })}
                      />
                    </SettingsGroup>
                    {desktopAvailable ? (
                      <SettingsGroup footer="Deletes the local record of which apps were focused on this PC. Billed time stays.">
                        <ActionRow tone="danger" label="Clear local history" onClick={() => setClearAppUsageOpen(true)} />
                      </SettingsGroup>
                    ) : null}
                    {describeFailedShortcuts(failedShortcuts) ? (
                      <SettingsGroup footer="Another app already owns that combination, so Kettles cannot use it system-wide.">
                        <ValueRow label="Unavailable shortcuts" value={failedShortcuts.join(", ")} />
                      </SettingsGroup>
                    ) : null}
                    <SettingsGroup
                      footer={
                        desktopAvailable
                          ? "Installing an update closes Kettles and reopens it."
                          : "Updates apply to the Windows app. The tray menu also has Check for Updates."
                      }
                    >
                      <ValueRow label="Version" value={appVersion ?? (desktopAvailable ? "—" : "Web")} />
                      <ActionRow
                        label={updateChecking ? "Checking…" : "Check for updates"}
                        disabled={!desktopAvailable || updateChecking}
                        onClick={() => void handleCheckForUpdates()}
                      />
                    </SettingsGroup>
                  </div>
                )}

                {screen === "pet" && desktopAvailable && (
                  <PetSettings
                    analog={analog}
                    activeMascot={activeMascot}
                    analogMascot={preferences?.analogMascot ?? "cat"}
                    defaultAnimation={preferences?.mascotDefaultAnimation || "waiting"}
                    animationFrequency={preferences?.mascotAnimationFrequency || "normal"}
                    notesEnabled={!!preferences?.petNotesIntegrationEnabled}
                    onChange={setPreferences}
                    onOpenReminders={() => router.push("/reminders")}
                  />
                )}

                {screen === "projects" && !initialLoadComplete && (
                  <WorkspaceLoading>
                    <SkeletonRows rows={4} rowClassName="h-12" />
                  </WorkspaceLoading>
                )}

                {screen === "projects" && initialLoadComplete && (
                  <div className="flex flex-col">
                    <SettingsGroup
                      inset="icon"
                      footer={projects.length === 0 ? "Add a project to group tracked time." : undefined}
                    >
                      <ActionRow label="Add project" onClick={() => setOpenAddProject(true)} />
                      {activeProjects.map((project) => (
                        <ProjectRow
                          key={project.id}
                          project={project}
                          clientName={clients.find((client) => client.id === project.clientId)?.name}
                          onEdit={() => handleEditProject(project)}
                          onArchive={() => archiveProject(project.id)}
                          onDelete={() => setDeleteTargetProject(project)}
                        />
                      ))}
                    </SettingsGroup>
                    {archivedProjects.length > 0 && (
                      <SettingsSection title="Archived">
                        <SettingsGroup inset="icon">
                          {archivedProjects.map((project) => (
                            <ProjectRow
                              key={project.id}
                              project={project}
                              archived
                              clientName={clients.find((client) => client.id === project.clientId)?.name}
                              onRestore={() => restoreProject(project.id)}
                              onDelete={() => setDeleteTargetProject(project)}
                            />
                          ))}
                        </SettingsGroup>
                      </SettingsSection>
                    )}
                  </div>
                )}

                {screen === "clients" && !initialLoadComplete && (
                  <WorkspaceLoading>
                    <SkeletonRows rows={4} rowClassName="h-12" />
                  </WorkspaceLoading>
                )}

                {screen === "clients" && initialLoadComplete && (
                  <SettingsGroup footer={clients.length === 0 ? "Add a client to set an hourly rate for billing." : undefined}>
                    <ActionRow label="Add client" onClick={handleOpenAddClient} />
                    {clients.map((client) => (
                      <div key={client.id} className="flex min-h-11 items-center">
                        <button
                          type="button"
                          onClick={() => handleOpenEditClient(client)}
                          className="focus-ring flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left transition-colors duration-fast ease-out-soft hover:bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] text-text-primary">{client.name}</span>
                            {client.company ? (
                              <span className="block truncate text-[13px] text-text-muted">{client.company}</span>
                            ) : null}
                          </span>
                          <span className="shrink-0 text-[13px] text-text-muted">${client.hourlyRate}/hr</span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="mr-2 h-11 w-11 text-error md:h-8 md:w-8"
                          aria-label={`Delete ${client.name}`}
                          onClick={() => setDeleteTargetClient(client)}
                        >
                          <Trash size={16} />
                        </Button>
                      </div>
                    ))}
                  </SettingsGroup>
                )}

                {screen === "data" && (
                  <div className="flex flex-col gap-6">
                    <SettingsGroup footer="Downloads projects, sessions, tasks, clients, and settings as JSON. Keep the file private. It includes billing details.">
                      <ActionRow label="Export backup" onClick={handleExportData} />
                    </SettingsGroup>
                    <SettingsGroup footer="Saves settings first, then clears offline data stored in this browser. Tasks, clients, and projects on the server stay. The workspace reloads and syncs again.">
                      <ActionRow tone="danger" label="Clear local cache" onClick={handleResetCache} />
                    </SettingsGroup>
                  </div>
                )}
              </div>
            </PageContent>
          )}
        </div>
      </SettingsColumn>

      <Modal
        open={openClientForm}
        onClose={() => setOpenClientForm(false)}
        title={editingClient ? "Edit Client Profile" : "Add New Client"}
      >
        <form onSubmit={handleSaveClient} className="flex flex-col gap-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientName" className="text-[12px] font-semibold text-text-secondary">Client Name *</label>
            <Input id="clientName" type="text" value={clientName} onChange={(event) => setClientName(event.target.value)} placeholder="Acme Corp" required disabled={clientFormLoading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientRate" className="text-[12px] font-semibold text-text-secondary">Hourly Rate ($) *</label>
            <Input id="clientRate" type="number" min="0" value={clientHourlyRate} onChange={(event) => setClientHourlyRate(Number(event.target.value))} placeholder="120" required disabled={clientFormLoading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientCompany" className="text-[12px] font-semibold text-text-secondary">Company Name</label>
            <Input id="clientCompany" type="text" value={clientCompany} onChange={(event) => setClientCompany(event.target.value)} placeholder="Acme Inc." disabled={clientFormLoading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientEmail" className="text-[12px] font-semibold text-text-secondary">Client Email</label>
            <Input id="clientEmail" type="email" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} placeholder="billing@acme.com" disabled={clientFormLoading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientPhone" className="text-[12px] font-semibold text-text-secondary">Client Phone</label>
            <Input id="clientPhone" type="tel" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} placeholder="+1 (555) 123-4567" disabled={clientFormLoading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clientNotes" className="text-[12px] font-semibold text-text-secondary">Billing Notes / Terms</label>
            <Textarea id="clientNotes" value={clientNotes} onChange={(event) => setClientNotes(event.target.value)} placeholder="Net 30 terms, sends monthly invoices" disabled={clientFormLoading} />
          </div>
          <div className="mt-lg flex justify-end gap-sm">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpenClientForm(false)} disabled={clientFormLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={clientFormLoading}>
              {clientFormLoading ? "Saving..." : editingClient ? "Update Client" : "Add Client"}
            </Button>
          </div>
        </form>
      </Modal>

      <AddProjectModal open={openAddProject} onClose={() => setOpenAddProject(false)} />
      <EditProjectModal
        open={openEditProject}
        project={editingProject}
        onClose={() => {
          setOpenEditProject(false);
          setEditingProject(undefined);
        }}
      />

      <ConfirmDialog
        open={deleteTargetProject !== null}
        title="Delete Project?"
        description={`"${deleteTargetProject?.name || "This project"}" and all of its tasks will be deleted. Time already logged is kept but no longer linked to a project. This can't be undone.`}
        pending={projectDeleting}
        onClose={() => setDeleteTargetProject(null)}
        onConfirm={handleDeleteProjectConfirm}
      />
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

function ProjectRow({
  project,
  clientName,
  archived,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  project: Project;
  clientName?: string;
  archived?: boolean;
  onEdit?: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-1 pr-2">
      <div className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4">
        <ProjectMark project={project} size={24} />
        <span className="min-w-0">
          <span className={cn("block truncate text-[14px] text-text-primary", archived && "text-text-muted")}>
            {project.name}
          </span>
          {clientName ? <span className="block truncate text-[13px] text-text-muted">{clientName}</span> : null}
        </span>
      </div>
      {onEdit ? (
        <Button type="button" variant="ghost" size="icon-sm" className="h-11 w-11 md:h-8 md:w-8" aria-label={`Edit ${project.name}`} onClick={onEdit}>
          <PencilSimple size={16} />
        </Button>
      ) : null}
      {onArchive ? (
        <Button type="button" variant="ghost" size="icon-sm" className="h-11 w-11 md:h-8 md:w-8" aria-label={`Archive ${project.name}`} onClick={onArchive}>
          <Archive size={16} />
        </Button>
      ) : null}
      {onRestore ? (
        <Button type="button" variant="ghost" size="icon-sm" className="h-11 w-11 text-success md:h-8 md:w-8" aria-label={`Restore ${project.name}`} onClick={onRestore}>
          <ArrowClockwise size={16} />
        </Button>
      ) : null}
      <Button type="button" variant="ghost" size="icon-sm" className="h-11 w-11 text-error md:h-8 md:w-8" aria-label={`Delete ${project.name}`} onClick={onDelete}>
        <Trash size={16} />
      </Button>
    </div>
  );
}

function PetSettings({
  analog,
  activeMascot,
  analogMascot,
  defaultAnimation,
  animationFrequency,
  notesEnabled,
  onChange,
  onOpenReminders,
}: {
  analog: boolean;
  activeMascot: "kettle" | "female";
  analogMascot: string;
  defaultAnimation: string;
  animationFrequency: string;
  notesEnabled: boolean;
  onChange: (patch: {
    activeMascot?: "kettle" | "female";
    analogMascot?: "cat" | "usual";
    mascotAnimationFrequency?: "off" | "calm" | "normal" | "lively";
    mascotDefaultAnimation?: string;
    petNotesIntegrationEnabled?: boolean;
  }) => void;
  onOpenReminders: () => void;
}) {
  const mascots = [
    {
      id: "kettle" as const,
      name: "Male",
      tagline: "Default",
      sheet: "/pet/assets/spritesheet.webp",
      cols: 8,
      rows: 11,
      cellW: 192,
      cellH: 208,
    },
    {
      id: "female" as const,
      name: "Female",
      tagline: "Companion",
      sheet: "/pet/assets/sprite-2-v2.clean.webp",
      cols: 8,
      rows: 11,
      cellW: 192,
      cellH: 208,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {analog ? (
        <SettingsGroup footer="Shown while Analog display is on.">
          <SelectRow
            id="analog-mascot"
            label="Analog mascot"
            leading={
              <PetSprite
                sheet="/pet/assets/analog-cat.png"
                className="shrink-0"
                style={{ width: 36, height: 40, backgroundSize: "800% 1100%", backgroundPosition: "0% 0%" }}
              />
            }
            value={analogMascot === "usual" ? "usual" : "cat"}
            onChange={(value) => onChange({ analogMascot: value === "usual" ? "usual" : "cat" })}
          >
            <option value="cat">Pixel cat</option>
            <option value="usual">Usual mascot</option>
          </SelectRow>
        </SettingsGroup>
      ) : null}

      <SettingsGroup footer={analog ? "Used when Analog is off, or when Analog mascot is set to your usual mascot." : "Pick who keeps you company on the desktop."}>
        <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
          {mascots.map((mascot) => {
            const selected = activeMascot === mascot.id;
            const frameH = 88;
            const frameW = Math.round((mascot.cellW / mascot.cellH) * frameH);
            return (
              <button
                key={mascot.id}
                type="button"
                onClick={() => onChange({ activeMascot: mascot.id })}
                aria-pressed={selected}
                aria-label={`${mascot.name} mascot${selected ? ", selected" : ""}`}
                className={cn(
                  "relative flex flex-col gap-2 rounded-lg p-3 text-left transition-colors duration-fast",
                  selected ? "bg-accent-dim" : "bg-surface-mid"
                )}
              >
                {selected ? (
                  <CheckCircle size={16} weight="fill" className="absolute right-2.5 top-2.5 text-accent" aria-hidden />
                ) : null}
                <span className="flex h-28 items-end justify-center overflow-hidden rounded-md bg-base pb-2">
                  <PetSprite
                    sheet={mascot.sheet}
                    style={{
                      width: frameW,
                      height: frameH,
                      backgroundRepeat: "no-repeat",
                      backgroundSize: `${mascot.cols * 100}% ${mascot.rows * 100}%`,
                      backgroundPosition: "0% 0%",
                    }}
                  />
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-[15px] font-medium text-text-primary">{mascot.name}</span>
                  <span className="text-[12px] text-text-muted">{mascot.tagline}</span>
                </span>
              </button>
            );
          })}
        </div>
      </SettingsGroup>

      <SettingsGroup footer="Waiting is the calm resting pose. Frequency is how often a gesture plays while nothing else is happening. Off only reacts to the timer and your mouse.">
        <SelectRow
          id="mascotDefaultAnimation"
          label="Resting pose"
          value={defaultAnimation}
          onChange={(value) => onChange({ mascotDefaultAnimation: value })}
        >
          <option value="waiting">Waiting</option>
          <option value="idle">Standing idle</option>
          <option value="working">Working</option>
          <option value="review">Reviewing</option>
          <option value="reading">Reading</option>
          <option value="sitting">Sitting</option>
        </SelectRow>
        <SelectRow
          id="mascotAnimationFrequency"
          label="Gestures"
          value={animationFrequency}
          onChange={(value) => onChange({ mascotAnimationFrequency: value as "off" | "calm" | "normal" | "lively" })}
        >
          <option value="off">Off</option>
          <option value="calm">Calm</option>
          <option value="normal">Normal</option>
          <option value="lively">Lively</option>
        </SelectRow>
      </SettingsGroup>

      <SettingsGroup footer="Right-click the mascot to open a notepad. Notes save to the active focus session, or become a task when nothing is running.">
        <SwitchRow
          id="petNotesIntegrationEnabled"
          label="Quick notes"
          checked={notesEnabled}
          onChange={(value) => onChange({ petNotesIntegrationEnabled: value })}
        />
      </SettingsGroup>

      <SettingsGroup footer="Break nudges and scheduled reminders live in Reminders. Your mascot delivers them on desktop.">
        <DrillRow label="Reminders" onClick={onOpenReminders} />
      </SettingsGroup>

      <SettingsGroup>
        <ActionRow
          label="Reset mascot"
          onClick={() =>
            onChange({
              activeMascot: "kettle",
              analogMascot: "cat",
              mascotAnimationFrequency: "normal",
              mascotDefaultAnimation: "waiting",
            })
          }
        />
      </SettingsGroup>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AuthGuard>
      <Suspense
        fallback={
          <div className="flex h-40 items-center justify-center">
            <KettleLoader />
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </AuthGuard>
  );
}
