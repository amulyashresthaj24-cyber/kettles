/**
 * App navigation grouped the way time apps split the rail:
 * daily tracking, planning, review, then billing. Settings lives in the footer.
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
    id: "track",
    label: "Track",
    items: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/tasks", label: "Tasks" },
      { href: "/timer", label: "Timer" },
      { href: "/calendar", label: "Calendar" },
      { href: "/drafts", label: "Drafts" },
      { href: "/reminders", label: "Reminders" },
    ],
  },
  {
    id: "plan",
    label: "Plan",
    items: [{ href: "/projects", label: "Projects" }],
  },
  {
    id: "analyze",
    label: "Analyze",
    items: [{ href: "/report", label: "Report" }],
  },
  {
    id: "bill",
    label: "Bill",
    items: [{ href: "/invoices", label: "Invoices" }],
  },
];

export const NAV_FOOTER_ITEMS: readonly NavItemDef[] = [
  { href: "/settings", label: "Settings" },
];

export const MOBILE_TAB_HREFS = ["/dashboard", "/tasks", "/timer", "/report"] as const;

export function allNavItems(): NavItemDef[] {
  return [...NAV_GROUPS.flatMap((group) => [...group.items]), ...NAV_FOOTER_ITEMS];
}

export function mobileMoreGroups(): NavGroupDef[] {
  const tabHrefs = new Set<string>(MOBILE_TAB_HREFS);
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !tabHrefs.has(item.href)),
  })).filter((group) => group.items.length > 0);
}
