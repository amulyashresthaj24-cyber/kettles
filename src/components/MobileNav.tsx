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
} from "@/components/ui/icon";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { isNavItemActive } from "@/lib/nav";

const TABS = [
  { href: "/dashboard", label: "Home", Icon: SquaresFour },
  { href: "/tasks", label: "Tasks", Icon: CheckSquare },
  { href: "/timer", label: "Timer", Icon: Timer },
  { href: "/report", label: "Report", Icon: ChartBar },
] as const;

const MORE = [
  { href: "/calendar", label: "Calendar", Icon: CalendarBlank },
  { href: "/drafts", label: "Drafts", Icon: Archive },
  { href: "/reminders", label: "Reminders", Icon: Bell },
  { href: "/invoices", label: "Invoices", Icon: Receipt },
  { href: "/projects", label: "Projects", Icon: FolderOpen },
  { href: "/settings", label: "Settings", Icon: Gear },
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
  const { user, signOut } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE.some((item) => isNavItemActive(pathname, item.href));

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
        <div className="flex flex-col gap-1">
          {MORE.map(({ href, label, Icon }) => {
            const active = isNavItemActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] font-medium",
                  active ? "bg-accent/10 text-accent" : "text-text-primary hover:bg-surface-mid"
                )}
              >
                <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />
                {label}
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
                void signOut();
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
