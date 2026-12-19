/**
 * Settings information architecture.
 *
 * The page is an index of grouped rows. Each row opens one screen. Legacy
 * `?tab=` values from the old sidebar (`profile`, `preferences`) still resolve
 * so existing links keep working.
 */

export const SETTINGS_SCREENS = [
  "root",
  "account",
  "password",
  "display",
  "timer",
  "desktop",
  "pet",
  "projects",
  "clients",
  "data",
] as const;

export type SettingsScreen = (typeof SETTINGS_SCREENS)[number];

const TAB_ALIASES: Record<string, SettingsScreen> = {
  profile: "account",
  preferences: "root",
  account: "account",
  password: "password",
  display: "display",
  timer: "timer",
  desktop: "desktop",
  pet: "pet",
  projects: "projects",
  clients: "clients",
  data: "data",
};

export const SCREEN_TITLES: Record<Exclude<SettingsScreen, "root">, string> = {
  account: "Account",
  password: "Password",
  display: "Display",
  timer: "Timer",
  desktop: "Desktop",
  pet: "Mascot",
  projects: "Projects",
  clients: "Clients",
  data: "Data & backup",
};

export type SettingsIndexRow = {
  screen: Exclude<SettingsScreen, "root" | "password" | "account">;
  section: string;
  label: string;
  keywords: string[];
  /** Hidden on the web index. The desktop app is the only place it applies. */
  desktopOnly?: boolean;
};

export const SETTINGS_INDEX: SettingsIndexRow[] = [
  {
    screen: "display",
    section: "Appearance",
    label: "Display",
    keywords: ["theme", "light", "dark", "analog", "color", "appearance", "night", "day"],
  },
  {
    screen: "timer",
    section: "Focus",
    label: "Timer",
    keywords: ["pomodoro", "focus", "duration", "whistle", "alarm", "sound", "break", "weekly", "target", "hours", "ai", "agent", "track"],
  },
  {
    screen: "desktop",
    section: "Desktop",
    label: "Desktop",
    keywords: ["idle", "pause", "auto-pause", "update", "version", "app activity", "focused app", "windows", "notification", "browser", "site", "website", "hostname", "extension"],
  },
  {
    screen: "pet",
    section: "Desktop",
    label: "Mascot",
    keywords: ["pet", "mascot", "animation", "sprite", "notes", "notepad", "cat"],
    desktopOnly: true,
  },
  {
    screen: "projects",
    section: "Workspace",
    label: "Projects",
    keywords: ["archive", "workspace", "folder"],
  },
  {
    screen: "clients",
    section: "Workspace",
    label: "Clients",
    keywords: ["billing", "rate", "hourly", "invoice", "company"],
  },
  {
    screen: "data",
    section: "Data",
    label: "Data & backup",
    keywords: ["export", "backup", "json", "cache", "reset", "download"],
  },
];

const ACCOUNT_HAYSTACK = [
  "account",
  "profile",
  "name",
  "email",
  "password",
  "google",
  "calendar",
  "sign in",
];

export function screenFromTab(tab: string | null | undefined): SettingsScreen {
  if (!tab) return "root";
  return TAB_ALIASES[tab] ?? "root";
}

export function tabForScreen(screen: SettingsScreen): string | null {
  return screen === "root" ? null : screen;
}

export function parentScreen(screen: SettingsScreen): SettingsScreen {
  return screen === "password" ? "account" : "root";
}

export function backLabel(screen: SettingsScreen): string {
  return screen === "password" ? "Account" : "Settings";
}

export function hrefForScreen(screen: SettingsScreen, currentSearch = ""): string {
  const params = new URLSearchParams(currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch);
  const tab = tabForScreen(screen);
  if (tab) params.set("tab", tab);
  else params.delete("tab");
  const query = params.toString();
  return query ? `/settings?${query}` : "/settings";
}

function matchesQuery(query: string, haystack: string[]): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const blob = haystack.join(" ").toLowerCase();
  return terms.every((term) => blob.includes(term));
}

export function filterSettingsIndex(
  query: string,
  options?: { includeDesktop?: boolean }
): { account: boolean; rows: SettingsIndexRow[] } {
  const includeDesktop = options?.includeDesktop ?? false;
  const rows = SETTINGS_INDEX.filter((row) => includeDesktop || !row.desktopOnly);
  const q = query.trim();
  if (!q) return { account: true, rows };
  return {
    account: matchesQuery(q, ACCOUNT_HAYSTACK),
    rows: rows.filter((row) => matchesQuery(q, [row.label, row.section, ...row.keywords])),
  };
}

export function groupSettingsRows(
  rows: SettingsIndexRow[]
): { section: string; rows: SettingsIndexRow[] }[] {
  const groups: { section: string; rows: SettingsIndexRow[] }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.section === row.section) last.rows.push(row);
    else groups.push({ section: row.section, rows: [row] });
  }
  return groups;
}

export function focusDurationLabel(minutes: number | undefined): string {
  if (!minutes) return "Open-ended";
  return `${minutes} min`;
}
