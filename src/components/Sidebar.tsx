"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CaretDown, CaretLeft, Gear, Lightning, MagnifyingGlass, Moon, Plus, SignOut, Sun, User } from "@/components/ui/icon";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { Kbd } from "./Kbd";
import { NAV_ICONS } from "./nav-icons";
import { GO_TO_KEYS } from "@/lib/shortcuts";
import { useApp } from "@/lib/store-supabase";
import { accountDisplayName } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";
import { Companion } from "./lcd/Companion";
import { useAnalog } from "@/lib/use-analog";
import { isDesktop, invoke } from "@/lib/desktop";
import { useNotification } from "@/components/ui/notification";
import { isNavItemActive } from "@/lib/nav";
import { NAV_FOOTER_ITEMS, navGroups } from "@/lib/nav-items";

function SidebarNavLink({
  href,
  label,
  pathname,
}: {
  href: string;
  label: string;
  pathname: string | null;
}) {
  const Icon = NAV_ICONS[href];
  const key = GO_TO_KEYS[href];
  const active = isNavItemActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-7 items-center gap-2 rounded-control px-2 text-[13px] font-medium focus-ring",
        active
          ? "bg-accent/10 text-accent"
          : "text-text-muted hover:bg-surface-raised hover:text-text-secondary"
      )}
    >
      {Icon && (
        <Icon
          size={16}
          weight={active ? "bold" : "regular"}
          className={cn("shrink-0", active ? "text-accent" : "text-text-faint")}
          aria-hidden
        />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {key && (
        <Kbd
          keys={["G", key.toUpperCase()]}
          className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      )}
    </Link>
  );
}

export default function Sidebar({
  onSearchClick,
  onNewTask,
  onHide,
  onShowShortcuts,
  theme = "dark",
  onToggleTheme,
}: {
  onSearchClick?: () => void;
  onNewTask?: () => void;
  onHide?: () => void;
  onShowShortcuts?: () => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
}) {
  const pathname = usePathname();
  const analog = useAnalog();
  const router = useRouter();
  const gameMode = useApp((s) => !!s.preferences?.gameModeEnabled);
  const user = useApp((s) => s.user);
  const profileName = useApp((s) => s.profile?.fullName);
  const displayName = accountDisplayName(user?.name, profileName);
  const [desktopReady, setDesktopReady] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLButtonElement>(null);
  const { signOut } = useAuth();
  const { notify } = useNotification();

  useEffect(() => {
    setDesktopReady(isDesktop());
  }, []);

  const enterPetMode = async () => {
    try {
      await invoke("enter_mini_mode");
    } catch (e) {
      notify({
        title: "Could not enter pet mode",
        description: e instanceof Error ? e.message : "The desktop shell did not accept the pet-mode request.",
        tone: "warning",
      });
    }
  };

  const accountEntries: MenuEntry[] = [
    {
      id: "theme",
      label: theme === "light" ? "Switch to dark mode" : "Switch to light mode",
      icon: theme === "light" ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />,
      onSelect: onToggleTheme,
    },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      icon: <ArrowRight size={14} aria-hidden />,
      keys: ["?"],
      onSelect: onShowShortcuts,
    },
    ...(desktopReady
      ? [
          {
            id: "pet-mode",
            label: "Pet mode",
            icon: <Lightning size={14} aria-hidden />,
            detail: "Alt+Shift+T",
            separated: true,
            onSelect: () => void enterPetMode(),
          },
          {
            id: "pet-settings",
            label: "Mascot and pet settings",
            icon: <Gear size={14} aria-hidden />,
            onSelect: () => router.push("/settings?tab=pet"),
          },
        ]
      : []),
    ...(user
      ? [
          {
            id: "sign-out",
            label: "Sign out",
            icon: <SignOut size={14} aria-hidden />,
            separated: true,
            onSelect: () => {
              void signOut().catch((error) => {
                notify({
                  title: "Could not sign out",
                  description: error instanceof Error ? error.message : "Try again.",
                  tone: "error",
                });
              });
            },
          },
        ]
      : []),
  ];

  return (
    <aside className="lcd-side hidden h-screen w-[220px] shrink-0 flex-col bg-surface px-2 py-3 md:flex">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-hide">
        <div className="flex items-center justify-between pl-1">
          <BrandMark size="sm" className="px-0" theme={theme} />
          <button
            type="button"
            onClick={onHide}
            aria-label="Hide sidebar"
            title="Hide sidebar ([)"
            className="flex h-7 w-7 items-center justify-center rounded-control text-text-faint transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring-inset"
          >
            <CaretLeft size={14} aria-hidden />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-1">
          <button
            type="button"
            onClick={onSearchClick}
            className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-control border border-border-subtle bg-canvas px-2 text-[13px] text-text-faint transition-colors duration-fast hover:border-border hover:text-text-muted focus-ring-inset"
          >
            <MagnifyingGlass size={13} aria-hidden />
            <span className="flex-1 text-left">Search</span>
            <Kbd keys={["mod", "K"]} />
          </button>
          <button
            type="button"
            onClick={onNewTask}
            aria-label="New task"
            title="New task (C)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control border border-border-subtle bg-surface-raised text-text-secondary transition-colors duration-fast hover:border-border hover:text-text-primary focus-ring-inset"
          >
            <Plus size={14} aria-hidden />
          </button>
        </div>

        <nav className="flex flex-col gap-3 px-1" aria-label="Main navigation">
          {navGroups(gameMode).map((group) => (
            <div key={group.id} className="flex flex-col gap-px">
              <p className="px-2 pb-1 text-[12px] font-medium text-text-faint">{group.label}</p>
              {group.items.map((item) => (
                <SidebarNavLink key={item.href} href={item.href} label={item.label} pathname={pathname} />
              ))}
            </div>
          ))}
        </nav>
      </div>

      {analog && <Companion />}
      <div className="flex flex-col gap-px px-1 pt-2">
        <nav className="flex flex-col gap-px" aria-label="Settings">
          {NAV_FOOTER_ITEMS.map((item) => (
            <SidebarNavLink key={item.href} href={item.href} label={item.label} pathname={pathname} />
          ))}
        </nav>
        <button
          ref={accountRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={accountOpen}
          onClick={() => setAccountOpen((o) => !o)}
          className={cn(
            "mt-1 flex h-11 items-center gap-2.5 rounded-control px-2 text-left transition-colors duration-fast hover:bg-surface-raised focus-ring",
            accountOpen && "bg-surface-raised"
          )}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-surface-mid text-[13px] font-semibold text-text-primary">
            {user ? displayName[0]?.toUpperCase() || "U" : <User size={13} className="text-text-muted" aria-hidden />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[13px] font-medium leading-tight text-text-primary">{displayName || "Guest"}</span>
            {user?.email && <span className="truncate text-[11px] leading-tight text-text-faint">{user.email}</span>}
          </span>
          <CaretDown size={11} className="shrink-0 text-text-faint" aria-hidden />
        </button>
        <Menu
          open={accountOpen}
          onClose={() => setAccountOpen(false)}
          anchorRef={accountRef}
          prefer="top"
          matchWidth
          label="Account"
          page={{ entries: accountEntries }}
        />
        {!user && (
          <Link href="/auth" className="px-2 py-1 text-[12px] text-accent hover:text-accent-hover focus-ring">
            Sign in
          </Link>
        )}
      </div>
    </aside>
  );
}
