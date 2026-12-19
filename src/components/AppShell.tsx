"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import { useAnalog } from "@/lib/use-analog";
import { ChartPatterns } from "./report/charts/chart-theme";
import Sidebar from "./Sidebar";
import { MobileNav } from "./MobileNav";
import { KettleLoader } from "./KettleLoader";
import { useAuth } from "@/lib/auth";
import { NotificationProvider } from "./ui/notification";
import { getSyncEngine } from "@/lib/sync-engine";
import { isDesktop } from "@/lib/desktop";
import { useApp } from "@/lib/store-supabase";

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
const DesktopShell = dynamic(
  () => import("./DesktopShell").then((mod) => mod.DesktopShell),
  { ssr: false }
);
const DesktopUpdatePrompt = dynamic(
  () => import("./DesktopUpdatePrompt").then((mod) => mod.DesktopUpdatePrompt),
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const [cmdOpen, setCmdOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");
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
  const isSharePage = pathname ? pathname.startsWith("/share") : false;
  const analog = useAnalog();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-analog", analog && !isMarketingPage);
  }, [analog, isMarketingPage]);
  const isPublicPage = isMarketingPage || isSharePage;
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
  // Skip on public share pages — no private workspace sync needed.
  useEffect(() => {
    if (isSharePage) return;
    getSyncEngine();
  }, [isSharePage]);

  // Preference writes are debounced, so a tab closed or backgrounded within
  // that window would drop the pending edit. Flush on the way out.
  //
  // Best-effort by nature: on a real `pagehide` the browser may kill the
  // document before the fetch completes. The edit is not lost — it stays in
  // the persisted store with preferencesDirty set, and the next loadProfile
  // pushes it. visibilitychange fires earlier and usually wins the race.
  useEffect(() => {
    if (isSharePage) return;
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
  }, [isSharePage]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((p) => !p);
      }
    };
    if (isSharePage) return;
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isSharePage]);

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
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("flowmate-theme", theme);
  }, [theme]);

  // Redirect to auth if not logged in (but not on auth/public pages)
  useEffect(() => {
    if (!loading && !user && !isAuthPage && !isOnboardingPage && !isPublicPage) {
      router.replace("/auth");
    }
  }, [user, loading, router, isAuthPage, isOnboardingPage, isPublicPage]);

  // Desktop app skips the public landing page entirely → sign in (or dashboard).
  // Legal pages stay reachable (e.g. from auth "Terms" links).
  useEffect(() => {
    if (isDesktopApp && isLandingPage && !loading) {
      router.replace(user ? "/dashboard" : "/auth");
    }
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

  if (isSharePage) {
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
        <DesktopShell />
        <DesktopUpdatePrompt />
        <ReminderAgent />
        {children}
      </NotificationProvider>
    );
  }

  return (
    <NotificationProvider>
      <DesktopShell />
      <DesktopUpdatePrompt />
      <ReminderAgent />
      {analog && pathname === "/report" && <ChartPatterns />}
      <div className="flex h-screen overflow-hidden bg-surface">
        <Sidebar
          onSearchClick={() => setCmdOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
        />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:gap-lg md:p-lg md:pb-lg">
          <div className="hidden items-center gap-lg md:flex">
            <div className="flex-1">
              {pathname !== "/timer" && <ActiveSessionBanner />}
            </div>
            <SyncStatusBadge />
          </div>
          <div className="page-pad-x flex items-start justify-end gap-sm pt-[var(--content-padding-y)] md:hidden">
            <div className="min-w-0 flex-1 empty:hidden">
              {pathname !== "/timer" && <ActiveSessionBanner />}
            </div>
            <SyncStatusBadge />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-base md:rounded-xl">
            <div className="page-pad h-full overflow-y-auto [&:has(.no-shell-padding)]:overflow-hidden [&:has(.no-shell-padding)]:p-0">
              <div className="page-stack [&:has(.no-shell-padding)]:h-full [&:has(.no-shell-padding)]:gap-0">{children}</div>
            </div>
          </div>
        </main>
        <MobileNav
          onSearchClick={() => setCmdOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
        />

        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onNewTask={() => setTaskOpen(true)}
          onNewProject={() => setProjectOpen(true)}
        />
        <AddTaskModal open={taskOpen} onClose={() => setTaskOpen(false)} />
        <AddProjectModal open={projectOpen} onClose={() => setProjectOpen(false)} />
      </div>
    </NotificationProvider>
  );
}

