"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import { useAnalog } from "@/lib/use-analog";
import { ChartPatterns } from "./report/charts/chart-theme";
import { ErrorBoundary } from "./ErrorBoundary";
import { IdleRecoveryCard } from "./IdleRecoveryCard";
import { KettleLoader } from "./KettleLoader";
import { useAuth } from "@/lib/auth";
import { NotificationProvider } from "./ui/notification";
import { StoreErrorBridge } from "./StoreErrorBridge";
import { getSyncEngine } from "@/lib/sync-engine";
import { isDesktop } from "@/lib/desktop";
import { resolvePathAfterAuth } from "@/lib/resolve-path-after-auth";
import { useApp } from "@/lib/store-supabase";
import { useAppShortcuts } from "@/lib/use-app-shortcuts";
import { List } from "./ui/icon";

const ActiveSessionBanner = dynamic(
  () => import("./ActiveSessionBanner").then((mod) => mod.ActiveSessionBanner),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("./CommandPalette").then((mod) => mod.CommandPalette),
  { ssr: false }
);
const AddTaskModal = dynamic(
  () => import("./AddTaskModal").then((mod) => mod.AddTaskModal),
  { ssr: false }
);
const AddProjectModal = dynamic(
  () => import("./AddProjectModal").then((mod) => mod.AddProjectModal),
  { ssr: false }
);
const TaskOverlays = dynamic(
  () => import("./TaskOverlays").then((mod) => mod.TaskOverlays),
  { ssr: false }
);
const ShortcutHelp = dynamic(
  () => import("./ShortcutHelp").then((mod) => mod.ShortcutHelp),
  { ssr: false }
);
const DesktopShell = dynamic(
  () => import("./DesktopShell").then((mod) => mod.DesktopShell),
  { ssr: false }
);
const DesktopUpdatePrompt = dynamic(
  () => import("./DesktopUpdatePrompt").then((mod) => mod.DesktopUpdatePrompt),
  { ssr: false }
);
const Sidebar = dynamic(() => import("./Sidebar"), { ssr: false });
const MobileNav = dynamic(
  () => import("./MobileNav").then((mod) => mod.MobileNav),
  { ssr: false }
);
const ReminderAgent = dynamic(
  () => import("./ReminderAgent").then((mod) => mod.ReminderAgent),
  { ssr: false }
);
const SyncStatusBadge = dynamic(
  () => import("./SyncStatusBadge").then((mod) => mod.SyncStatusBadge),
  { ssr: false }
);

const SIDEBAR_KEY = "flowmate-sidebar-hidden";

/** What the first-paint script applied. Starting from it keeps the first effect from writing the default over a saved choice. */
function paintedTheme(): "light" | "dark" {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [cmdOpen, setCmdOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(paintedTheme);
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isAuthPage = pathname ? pathname.startsWith("/auth") : false;
  const isOnboardingPage = pathname === "/onboarding";
  const isMiniTimerPage = pathname === "/mini-timer";
  // Public marketing pages (landing, legal, etc) render outside the app chrome
  // and are not auth-guarded. Keep this list in sync with src/app/(marketing).
  const isLandingPage = pathname === "/";
  const isLegalPage = pathname ? pathname.startsWith("/legal") : false;
  const isMarketingPage =
    isLandingPage ||
    isLegalPage ||
    pathname === "/features" ||
    pathname === "/pricing";
  const isCharacterPreview = process.env.NODE_ENV === "development" && pathname === "/character/preview";
  const isStandalone = isCharacterPreview || !!pathname?.startsWith("/share");
  const analog = useAnalog();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-analog", analog && !isMarketingPage);
  }, [analog, isMarketingPage]);
  const isPublicPage = isMarketingPage || isStandalone;
  // The desktop app has no use for the public landing page — go straight to
  // the app (sign in, or the dashboard if already authed).
  // NOTE: isDesktop() reads window globals, which differ between SSR (false)
  // and the Tauri webview (true). Reading it during render desyncs the first
  // client paint from the server HTML → hydration error. Resolve after mount.
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  useEffect(() => {
    setIsDesktopApp(isDesktop());
  }, []);

  // Boot the offline sync engine early so its connectivity listener is
  // registered before the app ever goes offline / comes back online.
  // Standalone pages do not need private workspace sync.
  useEffect(() => {
    if (isStandalone) return;
    getSyncEngine();
  }, [isStandalone]);

  // Preference writes are debounced, so a tab closed or backgrounded within
  // that window would drop the pending edit. Flush on the way out.
  //
  // Best-effort by nature: on a real `pagehide` the browser may kill the
  // document before the fetch completes. The edit is not lost — it stays in
  // the persisted store with preferencesDirty set, and the next loadProfile
  // pushes it. visibilitychange fires earlier and usually wins the race.
  useEffect(() => {
    if (isStandalone) return;
    const flush = () => {
      if (useApp.getState().preferencesDirty) {
        void useApp.getState().flushPreferences();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [isStandalone]);

  // The companion extension and another device can pause or end the open timer
  // while this window stays open. Refresh sessions when the window is shown
  // again, and while it stays visible, so the clock does not keep running here.
  useEffect(() => {
    if (isStandalone) return;
    const refreshSessions = () => {
      if (document.visibilityState !== "visible") return;
      const state = useApp.getState();
      if (!state.initialLoadComplete) return;
      void state.loadSessions();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshSessions();
    };
    document.addEventListener("visibilitychange", onVisible);
    const id = window.setInterval(refreshSessions, 15_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(id);
    };
  }, [isStandalone]);

  useEffect(() => {
    try {
      setSidebarHidden(window.localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {
      // Storage blocked: the sidebar just starts open.
    }
  }, []);
  const toggleSidebar = () => {
    const next = !sidebarHidden;
    setSidebarHidden(next);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
    } catch {
      // Not remembered; it still applies until reload.
    }
  };
  const toggleTheme = () => setTheme((current) => (current === "light" ? "dark" : "light"));

  const inWorkspace =
    !!user && !loading && !isPublicPage && !isAuthPage && !isOnboardingPage && !isMiniTimerPage;
  useAppShortcuts(inWorkspace, {
    togglePalette: () => setCmdOpen((open) => !open),
    openPalette: () => setCmdOpen(true),
    newTask: () => setTaskOpen(true),
    openHelp: () => setHelpOpen(true),
    toggleSidebar,
    goTo: (href) => router.push(href),
  });

  useEffect(() => {
    const syncTheme = () => {
      const stored = window.localStorage.getItem("flowmate-theme");
      if (stored === "light" || stored === "dark") {
        setTheme(stored);
      } else {
        setTheme("dark");
      }
    };
    syncTheme();

    window.addEventListener("flowmate-theme-changed", syncTheme);
    return () => window.removeEventListener("flowmate-theme-changed", syncTheme);
  }, []);


  useEffect(() => {
    if (isCharacterPreview) return;
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("flowmate-theme", theme);
  }, [theme, isCharacterPreview]);

  // Redirect to auth if not logged in (but not on auth/public pages)
  useEffect(() => {
    if (!loading && !user && !isAuthPage && !isOnboardingPage && !isPublicPage) {
      router.replace("/auth");
    }
  }, [user, loading, router, isAuthPage, isOnboardingPage, isPublicPage]);

  // Desktop app skips the public landing page entirely → sign in, onboarding, or dashboard.
  // Legal pages stay reachable (e.g. from auth "Terms" links).
  useEffect(() => {
    if (!isDesktopApp || !isLandingPage || loading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    let cancelled = false;
    void resolvePathAfterAuth().then((path) => {
      if (!cancelled) router.replace(path);
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktopApp, isLandingPage, loading, user, router]);

  // Public marketing / share pages bypass the app chrome and auth guard entirely —
  // except on desktop landing, where we show the loader while redirecting off it.
  if (isMarketingPage) {
    if (isDesktopApp && isLandingPage) {
      return (
        <div className="flex h-screen flex-col items-center justify-center bg-base">
          <KettleLoader message="Loading your workspace..." />
        </div>
      );
    }
    return <>{children}</>;
  }

  if (isStandalone) {
    return <NotificationProvider>{analog && <ChartPatterns />}{children}</NotificationProvider>;
  }

  // Show full-screen loading while checking auth (skip on auth page)
  if ((loading || !user) && !isAuthPage && !isOnboardingPage) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-base">
        <KettleLoader message={loading ? "Loading your workspace..." : "Redirecting to sign in..."} />
      </div>
    );
  }

  if (isAuthPage || isOnboardingPage) {
    return <>{children}</>;
  }

  if (isMiniTimerPage) {
    return (
      <NotificationProvider>
        <StoreErrorBridge />
        <DesktopShell />
        <DesktopUpdatePrompt />
        <ReminderAgent />
        {children}
      </NotificationProvider>
    );
  }

  return (
    <NotificationProvider>
      <StoreErrorBridge />
      <DesktopShell />
      <DesktopUpdatePrompt />
      <ReminderAgent />
      {analog && pathname === "/report" && <ChartPatterns />}
      <div className="flex h-screen overflow-hidden bg-surface">
        {!sidebarHidden && (
          <Sidebar
            onSearchClick={() => setCmdOpen(true)}
            onNewTask={() => setTaskOpen(true)}
            onHide={toggleSidebar}
            onShowShortcuts={() => setHelpOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        )}
        <main className="lcd-main flex min-w-0 flex-1 flex-col overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:p-sm">
          {/* Takes no room, and no gap, when it has nothing to say. */}
          <div className="hidden items-center gap-sm md:flex md:[&:has(>*:not(:empty))]:pb-sm">
            {sidebarHidden && (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Show sidebar"
                title="Show sidebar ([)"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring"
              >
                <List size={16} aria-hidden />
              </button>
            )}
            <div className="flex-1 empty:hidden">
              {/* In Analog the sidebar's cat keeps the clock. */}
              {pathname !== "/timer" && !(analog && !sidebarHidden) && <ActiveSessionBanner />}
            </div>
            <SyncStatusBadge />
          </div>
          <div className="page-pad-x flex items-start justify-end gap-sm pt-[var(--content-padding-y)] md:hidden">
            <div className="min-w-0 flex-1 empty:hidden">
              {pathname !== "/timer" && !(analog && pathname === "/dashboard") && <ActiveSessionBanner />}
            </div>
            <SyncStatusBadge />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-base md:rounded-xl md:border md:border-border-subtle">
            {/* An unresolved idle gap makes the ledger wrong if ignored.
                Keep it outside the page scroller so calendar and project
                workspace can still fill the pane. */}
            <div className="page-pad-x empty:hidden pt-[var(--content-padding-y)]">
              <ErrorBoundary label="Idle time">
                <IdleRecoveryCard />
              </ErrorBoundary>
            </div>
            <div className="page-pad h-full overflow-y-auto [&:has(.no-shell-padding)]:overflow-hidden [&:has(.no-shell-padding)]:p-0">
              <div className="page-stack [&:has(.no-shell-padding)]:h-full [&:has(.no-shell-padding)]:gap-0">{children}</div>
            </div>
          </div>
        </main>
        <MobileNav
          onSearchClick={() => setCmdOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onNewTask={() => setTaskOpen(true)}
          onNewProject={() => setProjectOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToggleSidebar={toggleSidebar}
          onShowShortcuts={() => setHelpOpen(true)}
        />
        <TaskOverlays />
        <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} isDesktopApp={isDesktopApp} />
        <AddTaskModal open={taskOpen} onClose={() => setTaskOpen(false)} />
        <AddProjectModal open={projectOpen} onClose={() => setProjectOpen(false)} />
      </div>
    </NotificationProvider>
  );
}

