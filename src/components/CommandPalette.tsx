"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CaretLeft,
  CaretRight,
  List,
  MagnifyingGlass,
  Moon,
  Pause,
  Play,
  Plus,
  Sun,
  Timer,
} from "@/components/ui/icon";
import type { MenuEntry, MenuPage } from "@/components/ui/menu";
import { rankBySearch } from "@/lib/command-search";
import { indexById } from "@/lib/collections";
import { NAV_FOOTER_ITEMS, navGroups } from "@/lib/nav-items";
import { GO_TO_KEYS } from "@/lib/shortcuts";
import { useApp } from "@/lib/store-supabase";
import { targetTaskIds, useTaskUi } from "@/lib/task-ui";
import { useTaskActions } from "@/lib/use-task-actions";
import { cn } from "@/lib/utils";
import { Kbd } from "./Kbd";
import { NAV_ICONS } from "./nav-icons";
import { ProjectMark } from "./ProjectMark";
import { CheckMark, StatusIcon } from "./TaskGlyphs";
import { taskMenuPage } from "./task-menu";
import { Modal } from "@/components/ui/modal";

type Item = MenuEntry & { group: string };

/** Tasks shown before anything is typed. Search covers all of them. */
const IDLE_TASKS = 6;
const MAX_RESULTS = 60;

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNewTask: () => void;
  onNewProject: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onShowShortcuts: () => void;
}

export function CommandPalette(props: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      variant="palette"
      ariaLabel="Command palette"
      initialFocusRef={inputRef}
      className="flex max-w-[620px] flex-col overflow-hidden p-0"
    >
      {/* Mounted per opening, so it always starts empty. */}
      <Palette {...props} inputRef={inputRef} />
    </Modal>
  );
}

function Palette({
  onClose,
  onNewTask,
  onNewProject,
  theme,
  onToggleTheme,
  onToggleSidebar,
  onShowShortcuts,
  inputRef,
}: CommandPaletteProps & { inputRef: React.RefObject<HTMLInputElement> }) {
  const router = useRouter();
  const tasks = useApp((s) => s.tasks);
  const projects = useApp((s) => s.projects);
  const gameMode = useApp((s) => !!s.preferences?.gameModeEnabled);
  const session = useApp((s) =>
    s.activeSessionId ? s.sessions.find((x) => x.id === s.activeSessionId) : undefined
  );
  const idlePending = useApp((s) => !!s.pendingIdleRecoverySessionId);
  const pauseSession = useApp((s) => s.pauseSession);
  const resumeSession = useApp((s) => s.resumeSession);
  const actions = useTaskActions();

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [path, setPath] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  // Whatever was selected or under the cursor when the palette opened.
  const [targetIds] = useState(() => targetTaskIds());
  const targets = useMemo(() => tasks.filter((t) => targetIds.includes(t.id)), [tasks, targetIds]);

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => router.push(href);
    const list: Item[] = [];

    if (targets.length > 0) {
      list.push(
        ...taskMenuPage(targets, projects, actions).entries.map((entry) => ({
          ...entry,
          id: `target-${entry.id}`,
          group: targets.length === 1 ? targets[0].title : `${targets.length} selected tasks`,
        }))
      );
    }
    if (session?.state === "finishing") {
      list.push({
        id: "timer-review",
        group: "Timer",
        label: "Review session",
        keywords: "finish log time",
        icon: <Timer size={15} aria-hidden />,
        onSelect: go("/timer"),
      });
    }
    if (session?.state === "running" || session?.state === "paused") {
      const paused = session.state === "paused";
      if (!(paused && idlePending)) {
        list.push({
          id: "timer-toggle",
          group: "Timer",
          label: paused ? "Resume timer" : "Pause timer",
          icon: paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />,
          onSelect: () => void (paused ? resumeSession() : pauseSession()),
        });
      }
      if (!idlePending) {
        list.push({
          id: "timer-finish",
          group: "Timer",
          label: "Finish session",
          keywords: "stop log time",
          icon: <Timer size={15} aria-hidden />,
          onSelect: go("/timer?finish=1"),
        });
      }
    }
    list.push(
      {
        id: "new-task",
        group: "Create",
        label: "New task",
        keywords: "create add",
        keys: ["C"],
        icon: <Plus size={15} aria-hidden />,
        onSelect: onNewTask,
      },
      {
        id: "new-project",
        group: "Create",
        label: "New project",
        keywords: "create add",
        icon: <Plus size={15} aria-hidden />,
        onSelect: onNewProject,
      }
    );
    for (const nav of [...navGroups(gameMode).flatMap((g) => [...g.items]), ...NAV_FOOTER_ITEMS]) {
      const Icon = NAV_ICONS[nav.href];
      const key = GO_TO_KEYS[nav.href];
      list.push({
        id: `nav-${nav.href}`,
        group: "Go to",
        label: nav.label,
        keywords: "go to open",
        keys: key ? ["G", "then", key.toUpperCase()] : undefined,
        icon: Icon ? <Icon size={15} aria-hidden /> : undefined,
        onSelect: go(nav.href),
      });
    }
    list.push(
      {
        id: "theme",
        group: "App",
        label: theme === "light" ? "Switch to dark mode" : "Switch to light mode",
        keywords: "theme appearance",
        icon: theme === "light" ? <Moon size={15} aria-hidden /> : <Sun size={15} aria-hidden />,
        onSelect: onToggleTheme,
      },
      {
        id: "sidebar",
        group: "App",
        label: "Show or hide the sidebar",
        keys: ["["],
        icon: <List size={15} aria-hidden />,
        onSelect: onToggleSidebar,
      },
      {
        id: "shortcuts",
        group: "App",
        label: "Keyboard shortcuts",
        keywords: "help keys",
        keys: ["?"],
        icon: <ArrowRight size={15} aria-hidden />,
        onSelect: onShowShortcuts,
      }
    );

    const live = tasks.filter((t) => !t.archived && !t.deletedAt);
    const projectById = indexById(projects);
    const openFirst = [...live].sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)
    );
    for (const task of openFirst) {
      list.push({
        id: `task-${task.id}`,
        group: "Tasks",
        label: task.title || "Untitled task",
        icon: <StatusIcon status={task.status} size={15} />,
        detail: task.projectId ? projectById.get(task.projectId)?.name : undefined,
        onSelect: () => useTaskUi.getState().openDetail(task.id),
      });
    }
    for (const project of projects) {
      list.push({
        id: `project-${project.id}`,
        group: "Projects",
        label: project.name,
        icon: <ProjectMark project={project} size={16} />,
        onSelect: go(`/projects/view?id=${project.id}`),
      });
    }
    return list;
  }, [
    actions, gameMode, onNewProject, onNewTask, onShowShortcuts, onToggleSidebar, onToggleTheme,
    idlePending, pauseSession, projects, resumeSession, router, session?.state, targets, tasks, theme,
  ]);

  // Submenus by id, so checks inside them follow live data.
  const page = path.reduce<{ title?: string; entries: MenuEntry[] } | null>((at, id) => {
    const next = (at?.entries ?? items).find((entry) => entry.id === id)?.submenu;
    return next ?? at;
  }, null) as MenuPage | null;

  const groups = useMemo<[string, MenuEntry[]][]>(() => {
    if (page) return [["", rankBySearch(page.entries, query)]];
    let shown: Item[];
    if (query.trim()) {
      shown = rankBySearch(items, query).slice(0, MAX_RESULTS);
    } else {
      let idleTasks = 0;
      shown = items.filter((item) => item.group !== "Tasks" || (idleTasks += 1) <= IDLE_TASKS);
    }
    const byGroup = new Map<string, MenuEntry[]>();
    for (const item of shown) byGroup.set(item.group, [...(byGroup.get(item.group) ?? []), item]);
    return Array.from(byGroup);
  }, [items, page, query]);

  const flat = useMemo(() => groups.flatMap(([, entries]) => entries), [groups]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const enter = (nextPath: string[]) => {
    setPath(nextPath);
    setQuery("");
    setCursor(0);
    inputRef.current?.focus();
  };

  const run = (entry: MenuEntry | undefined) => {
    if (!entry || entry.disabled) return;
    if (entry.submenu) {
      enter([...path, entry.id]);
      return;
    }
    // Close first: what opens next must record the page, not this input, as
    // the place to return focus to.
    onClose();
    entry.onSelect?.();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const back = path.length > 0 && ((event.key === "Backspace" && !query) || event.key === "Escape");
    if (back) {
      event.preventDefault();
      event.stopPropagation();
      enter(path.slice(0, -1));
    } else if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n")) {
      event.preventDefault();
      setCursor((c) => (flat.length ? (c + 1) % flat.length : 0));
    } else if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p")) {
      event.preventDefault();
      setCursor((c) => (flat.length ? (c - 1 + flat.length) % flat.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(flat[cursor]);
    }
  };

  let index = -1;
  return (
    <div className="flex min-h-0 flex-col" onKeyDown={onKeyDown}>
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border-subtle px-4">
        {path.length > 0 ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => enter(path.slice(0, -1))}
            aria-label="Back"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-text-muted hover:bg-surface-mid hover:text-text-primary"
          >
            <CaretLeft size={14} aria-hidden />
          </button>
        ) : (
          <MagnifyingGlass size={16} className="shrink-0 text-text-muted" aria-hidden />
        )}
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
          }}
          role="combobox"
          aria-expanded
          aria-controls="command-results"
          aria-activedescendant={flat[cursor] ? `command-${cursor}` : undefined}
          aria-label={page?.title ?? "Search or run a command"}
          placeholder={page?.title ? `${page.title}...` : "Search tasks and projects, or run a command..."}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-text-primary outline-none placeholder:text-text-faint"
        />
      </div>

      <div id="command-results" role="listbox" aria-label="Results" ref={listRef} className="max-h-[min(420px,56vh)] overflow-y-auto p-1">
        {flat.length === 0 && (
          <p className="px-3 py-8 text-center text-[13px] text-text-muted">
            Nothing matches &ldquo;{query}&rdquo;
          </p>
        )}
        {groups.map(([group, entries]) => (
          <div key={group || "page"} role="group" aria-label={group || page?.title}>
            {group && (
              <p className="truncate px-2.5 pb-1 pt-2 text-[12px] font-medium text-text-faint">{group}</p>
            )}
            {entries.map((entry) => {
              index += 1;
              const at = index;
              const active = cursor === at;
              return (
                <button
                  key={entry.id}
                  id={`command-${at}`}
                  data-idx={at}
                  type="button"
                  role="option"
                  aria-selected={active}
                  tabIndex={-1}
                  disabled={entry.disabled}
                  onMouseMove={() => !active && setCursor(at)}
                  onClick={() => run(entry)}
                  className={cn(
                    "flex h-8 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] outline-none disabled:opacity-40 max-md:h-11",
                    entry.danger ? "text-error" : "text-text-primary",
                    active && (entry.danger ? "bg-error-subtle" : "bg-surface-mid")
                  )}
                >
                  {entry.icon && (
                    <span className={cn("flex w-4 shrink-0 justify-center", !entry.danger && "text-text-muted")}>
                      {entry.icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                  {entry.detail && (
                    <span className="max-w-[160px] truncate text-[12px] text-text-faint">{entry.detail}</span>
                  )}
                  {entry.checked && <CheckMark size={14} className="shrink-0 text-accent" />}
                  {/* Digits pick a row in a menu, but here they are typed into the search. */}
                  {entry.keys && !page && <Kbd keys={entry.keys} className="max-md:hidden" />}
                  {entry.submenu && <CaretRight size={12} className="shrink-0 text-text-faint" aria-hidden />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
