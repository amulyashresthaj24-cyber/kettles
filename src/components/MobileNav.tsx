"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarBlank,
  ChartBar,
  CheckSquare,
  DotsThreeOutline,
  FolderOpen,
  Archive,
  Gear,
  Receipt,
  MagnifyingGlass,
  Moon,
  SignOut,
  SquaresFour,
  Sun,
  Timer,
  User,
} from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import { useAuth } from "@/lib/auth";
import { useNotification } from "@/components/ui/notification";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { isNavItemActive } from "@/lib/nav";
import { NAV_FOOTER_ITEMS, mobileMoreGroups } from "@/lib/nav-items";

const NAV_ICONS = {
  "/dashboard": SquaresFour,
  "/tasks": CheckSquare,
  "/timer": Timer,
  "/calendar": CalendarBlank,
  "/drafts": Archive,
  "/reminders": Bell,
  "/character": User,
  "/projects": FolderOpen,
  "/report": ChartBar,
  "/invoices": Receipt,
  "/settings": Gear,
} as const;

const TABS = [
  { href: "/dashboard", label: "Home", Icon: SquaresFour },
  { href: "/tasks", label: "Tasks", Icon: CheckSquare },
  { href: "/timer", label: "Timer", Icon: Timer },
  { href: "/report", label: "Report", Icon: ChartBar },
] as const;

export function MobileNav({
  onSearchClick,
  theme = "dark",
  onToggleTheme,
}: {
  onSearchClick?: () => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const gameMode = useApp((s) => !!s.preferences?.gameModeEnabled);
  const { user, signOut } = useAuth();
  const { notify } = useNotification();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreGroups = mobileMoreGroups(gameMode);
  const moreItems = [...moreGroups.flatMap((group) => group.items), ...NAV_FOOTER_ITEMS];
  const moreActive = moreItems.some((item) => isNavItemActive(pathname, item.href));

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-sticky border-t border-border-subtle bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Primary"
      >
        <ul className="grid grid-cols-5">
          {TABS.map(({ href, label, Icon }) => {
            const active = isNavItemActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                    active ? "text-accent" : "text-text-muted"
                  )}
                >
                  <Icon size={22} weight={active ? "fill" : "regular"} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
              className={cn(
                "flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                moreActive ? "text-accent" : "text-text-muted"
              )}
            >
              <DotsThreeOutline size={22} weight={moreActive ? "fill" : "regular"} aria-hidden />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} variant="sheet" title="More">
        <div className="flex flex-col gap-3">
          {moreGroups.map((group) => (
            <div key={group.id} className="flex flex-col gap-1">
              <p className="px-3 pb-0.5 text-[12px] font-medium text-text-faint">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item.href as keyof typeof NAV_ICONS];
                const active = isNavItemActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] font-medium",
                      active ? "bg-accent/10 text-accent" : "text-text-primary hover:bg-surface-mid"
                    )}
                  >
                    {Icon && <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />}
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
          {NAV_FOOTER_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.href as keyof typeof NAV_ICONS];
            const active = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] font-medium",
                  active ? "bg-accent/10 text-accent" : "text-text-primary hover:bg-surface-mid"
                )}
              >
                {Icon && <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />}
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onSearchClick?.();
            }}
            className="flex min-h-11 items-center gap-3 rounded-control px-3 text-left text-[15px] font-medium text-text-primary hover:bg-surface-mid"
          >
            <MagnifyingGlass size={20} weight="regular" aria-hidden />
            Search
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-11 items-center gap-3 rounded-control px-3 text-left text-[15px] font-medium text-text-primary hover:bg-surface-mid"
          >
            {theme === "light" ? (
              <Sun size={20} weight="regular" aria-hidden />
            ) : (
              <Moon size={20} weight="regular" aria-hidden />
            )}
            {theme === "light" ? "Light mode" : "Dark mode"}
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                void signOut().catch((error) => {
                  notify({
                    title: "Could not sign out",
                    description: error instanceof Error ? error.message : "Try again.",
                    tone: "error",
                  });
                });
              }}
              className="flex min-h-11 items-center gap-3 rounded-control px-3 text-left text-[15px] font-medium text-error hover:bg-error/10"
            >
              <SignOut size={20} weight="regular" aria-hidden />
              Sign out
            </button>
          ) : (
            <Link
              href="/auth"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] font-medium text-accent"
            >
              Sign in
            </Link>
          )}
        </div>
      </Modal>
    </>
  );
}
