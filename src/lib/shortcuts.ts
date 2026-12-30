/**
 * Every keyboard shortcut in the app, in one place.
 *
 * Before this existed, shortcuts were split between Rust (global hotkeys in
 * src-tauri/src/lib.rs), AppShell, and the timer page, and the only hint any
 * user ever saw was a `title` attribute on one sidebar button. The help overlay
 * and the Settings > Keyboard section both render from this list, so a shortcut
 * that is not listed here is invisible — keep it in sync when adding one.
 */

import { allNavItems } from "./nav-items";

export type ShortcutScope = "global" | "app" | "go" | "tasks" | "timer" | "palette";

export interface ShortcutDef {
  /** Key labels, rendered as separate <kbd> chips. "then" is drawn as a word. */
  keys: string[];
  description: string;
  scope: ShortcutScope;
  /** Desktop-only shortcuts are hidden on web, where they cannot fire. */
  desktopOnly?: boolean;
}

export const SCOPE_LABELS: Record<ShortcutScope, string> = {
  global: "System-wide",
  app: "Anywhere in the app",
  go: "Go to",
  tasks: "Task list and board",
  timer: "Timer",
  palette: "Command palette",
};

export const SCOPE_HINTS: Partial<Record<ShortcutScope, string>> = {
  global: "Works even when Kettles is not focused.",
  go: "Press G, let go, then the second key.",
  tasks: "Acts on the selection, or the row you are on.",
  timer: "Ignored while typing in a field.",
};

/** Ctrl on Windows/Linux, ⌘ on macOS. Resolved at render time. */
export function modKey(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";
}

/** Second key of a G sequence, by route. Every nav destination has one. */
export const GO_TO_KEYS: Record<string, string> = {
  "/dashboard": "d",
  "/tasks": "t",
  "/timer": "f",
  "/reminders": "n",
  "/calendar": "c",
  "/projects": "p",
  "/report": "r",
  "/invoices": "i",
  "/drafts": "a",
  "/settings": "s",
};

const GO_TO_LABELS: Record<string, string> = Object.fromEntries(
  allNavItems().map((item) => [item.href, item.label])
);

export function goToHref(key: string): string | undefined {
  const pressed = key.toLowerCase();
  return Object.keys(GO_TO_KEYS).find((href) => GO_TO_KEYS[href] === pressed);
}

/** Copy for a desktop global shortcut the OS refused to register. */
export function describeFailedShortcuts(failed: string[]): string | null {
  const names = failed.map((name) => name.trim()).filter(Boolean);
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is already used by another app.`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are already used by another app.`;
}

export const SHORTCUTS: ShortcutDef[] = [
  // Registered in src-tauri/src/lib.rs. Registration is best-effort: another
  // app may already own the combination.
  { keys: ["Alt", "Shift", "Space"], description: "Pause or resume the timer", scope: "global", desktopOnly: true },
  { keys: ["Alt", "Shift", "T"], description: "Toggle pet mode", scope: "global", desktopOnly: true },

  { keys: ["mod", "K"], description: "Open the command palette", scope: "app" },
  { keys: ["/"], description: "Search", scope: "app" },
  { keys: ["C"], description: "New task", scope: "app" },
  // A browser keeps Ctrl+N for its own new window.
  { keys: ["mod", "N"], description: "New task", scope: "app", desktopOnly: true },
  { keys: ["mod", ","], description: "Open settings", scope: "app" },
  { keys: ["["], description: "Show or hide the sidebar", scope: "app" },
  { keys: ["?"], description: "Show this shortcut list", scope: "app" },

  ...Object.entries(GO_TO_KEYS).map(([href, key]) => ({
    keys: ["G", "then", key.toUpperCase()],
    description: GO_TO_LABELS[href],
    scope: "go" as const,
  })),

  { keys: ["J", "K"], description: "Move down or up (arrow keys work too)", scope: "tasks" },
  { keys: ["Enter"], description: "Open the task", scope: "tasks" },
  { keys: ["X"], description: "Select", scope: "tasks" },
  { keys: ["Shift", "↑", "↓"], description: "Extend the selection", scope: "tasks" },
  { keys: ["mod", "A"], description: "Select all", scope: "tasks" },
  { keys: ["Esc"], description: "Clear the selection", scope: "tasks" },
  { keys: ["S"], description: "Change status", scope: "tasks" },
  { keys: ["P"], description: "Change priority", scope: "tasks" },
  { keys: ["Shift", "P"], description: "Move to project", scope: "tasks" },
  { keys: ["Shift", "D"], description: "Set due date", scope: "tasks" },
  { keys: ["T"], description: "Start the timer", scope: "tasks" },
  { keys: ["E"], description: "Edit", scope: "tasks" },
  { keys: ["#"], description: "Archive", scope: "tasks" },
  { keys: ["Delete"], description: "Delete", scope: "tasks" },
  { keys: ["."], description: "Open the actions menu", scope: "tasks" },
  { keys: ["mod", "B"], description: "Switch between list and board", scope: "tasks" },
  { keys: ["Shift", "V"], description: "Display options", scope: "tasks" },

  { keys: ["Space"], description: "Pause or resume", scope: "timer" },
  { keys: ["F"], description: "Finish the session", scope: "timer" },
  { keys: ["N"], description: "Add a note", scope: "timer" },
  { keys: ["Esc"], description: "Close notes", scope: "timer" },

  { keys: ["↑", "↓"], description: "Move between results", scope: "palette" },
  { keys: ["Enter"], description: "Run the selected result", scope: "palette" },
  { keys: ["Backspace"], description: "Go back a step", scope: "palette" },
  { keys: ["Esc"], description: "Close the palette", scope: "palette" },
];

/** Resolve the "mod" placeholder to the platform key. */
export function renderKeys(keys: string[]): string[] {
  const mod = modKey();
  return keys.map((k) => (k === "mod" ? mod : k));
}

export function shortcutsByScope(isDesktopApp: boolean): [ShortcutScope, ShortcutDef[]][] {
  const scopes: ShortcutScope[] = ["app", "go", "tasks", "timer", "palette", "global"];
  return scopes
    .map((scope) => [
      scope,
      SHORTCUTS.filter((s) => s.scope === scope && (!s.desktopOnly || isDesktopApp)),
    ] as [ShortcutScope, ShortcutDef[]])
    .filter(([, list]) => list.length > 0);
}
