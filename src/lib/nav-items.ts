/**
 * App navigation grouped by how the day actually runs:
 * do the work, plan the work, then review and bill it. Settings lives in the footer.
 */

export interface NavItemDef {
  href: string;
  label: string;
}

export interface NavGroupDef {
  id: string;
  label: string;
  items: readonly NavItemDef[];
}

export const NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: "today",
    label: "Today",
    items: [
      { href: "/tasks", label: "Tasks" },
      { href: "/timer", label: "Timer" },
      { href: "/reminders", label: "Reminders" },
    ],
  },
  {
    id: "plan",
    label: "Plan",
    items: [
      { href: "/calendar", label: "Calendar" },
      { href: "/projects", label: "Projects" },
      { href: "/dashboard", label: "Dashboard" },
    ],
  },
  {
    id: "review",
    label: "Review",
    items: [
      { href: "/report", label: "Report" },
      { href: "/invoices", label: "Invoices" },
      { href: "/drafts", label: "Drafts" },
    ],
  },
];

/** Shown under Today only while Game Mode is on. */
export const GAME_MODE_NAV_ITEM: NavItemDef = { href: "/character", label: "Character" };

export function navGroups(gameMode = false): readonly NavGroupDef[] {
  if (!gameMode) return NAV_GROUPS;
  return NAV_GROUPS.map((group) =>
    group.id === "today" ? { ...group, items: [...group.items, GAME_MODE_NAV_ITEM] } : group
  );
}

export const NAV_FOOTER_ITEMS: readonly NavItemDef[] = [
  { href: "/settings", label: "Settings" },
];

export const MOBILE_TAB_HREFS = ["/dashboard", "/tasks", "/timer", "/report"] as const;

export function allNavItems(): NavItemDef[] {
  return [...NAV_GROUPS.flatMap((group) => [...group.items]), ...NAV_FOOTER_ITEMS];
}

export function mobileMoreGroups(gameMode = false): NavGroupDef[] {
  const tabHrefs = new Set<string>(MOBILE_TAB_HREFS);
  return navGroups(gameMode).map((group) => ({
    ...group,
    items: group.items.filter((item) => !tabHrefs.has(item.href)),
  })).filter((group) => group.items.length > 0);
}
