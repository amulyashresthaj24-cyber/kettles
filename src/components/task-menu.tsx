import {
  Archive,
  ArrowUpRight,
  CalendarBlank,
  FolderOpen,
  PencilSimple,
  Play,
  Trash,
  X,
} from "@/components/ui/icon";
import type { MenuEntry, MenuPage } from "@/components/ui/menu";
import { PriorityIcon, StatusIcon } from "./TaskGlyphs";
import { ProjectMark } from "./ProjectMark";
import { toLocalDateString } from "@/lib/billed";
import type { TaskMenuPageId } from "@/lib/task-menu-pages";
import { useTaskUi } from "@/lib/task-ui";
import {
  PRIORITY_LABELS,
  PRIORITY_ORDER,
  STATUS_LABELS,
  STATUS_ORDER,
  addDays,
  describeDue,
  dueDay,
} from "@/lib/task-view";
import type { Project, Task } from "@/lib/types";
import type { TaskActions } from "@/lib/use-task-actions";

/** The value every task shares, or undefined when they differ. */
function shared<T>(tasks: Task[], read: (task: Task) => T): T | undefined {
  if (tasks.length === 0) return undefined;
  const first = read(tasks[0]);
  return tasks.every((task) => read(task) === first) ? first : undefined;
}

export function statusPage(tasks: Task[], actions: TaskActions): MenuPage {
  const ids = tasks.map((t) => t.id);
  const current = shared(tasks, (t) => t.status);
  return {
    title: "Change status",
    entries: STATUS_ORDER.map((status, i) => ({
      id: status,
      label: STATUS_LABELS[status],
      icon: <StatusIcon status={status} size={14} />,
      keys: [String(i + 1)],
      checked: current === status,
      onSelect: () => void actions.setStatus(ids, status),
    })),
  };
}

export function priorityPage(tasks: Task[], actions: TaskActions): MenuPage {
  const ids = tasks.map((t) => t.id);
  const current = shared(tasks, (t) => t.urgency);
  return {
    title: "Change priority",
    entries: PRIORITY_ORDER.map((urgency, i) => ({
      id: urgency,
      label: PRIORITY_LABELS[urgency],
      icon: <PriorityIcon urgency={urgency} size={14} />,
      keys: [String(i + 1)],
      checked: current === urgency,
      onSelect: () => void actions.setPriority(ids, urgency),
    })),
  };
}

export function projectPage(tasks: Task[], projects: Project[], actions: TaskActions): MenuPage {
  const ids = tasks.map((t) => t.id);
  const current = shared(tasks, (t) => t.projectId || null);
  const open = projects.filter((p) => !p.archived && p.status !== "archived");
  return {
    title: "Move to project",
    searchPlaceholder: "Search projects...",
    entries: [
      {
        id: "none",
        label: "No project",
        icon: <X size={14} aria-hidden />,
        checked: current === null,
        onSelect: () => void actions.setProject(ids, null, ""),
      },
      ...open.map((project) => ({
        id: project.id,
        label: project.name,
        icon: <ProjectMark project={project} size={16} />,
        checked: current === project.id,
        onSelect: () => void actions.setProject(ids, project.id, project.name),
      })),
    ],
  };
}

export function duePage(tasks: Task[], actions: TaskActions, onPickDate?: () => void): MenuPage {
  const ids = tasks.map((t) => t.id);
  const current = shared(tasks, (t) => dueDay(t));
  const now = new Date();
  // Next Monday, never today.
  const toMonday = (8 - now.getDay()) % 7 || 7;
  const days: [string, string, Date][] = [
    ["today", "Today", now],
    ["tomorrow", "Tomorrow", addDays(now, 1)],
    ["monday", "Next Monday", addDays(now, toMonday)],
    ["fortnight", "In two weeks", addDays(now, 14)],
  ];
  const entries: MenuEntry[] = days.map(([id, label, date], i) => {
    const day = toLocalDateString(date);
    return {
      id,
      label,
      icon: <CalendarBlank size={14} aria-hidden />,
      detail: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      keys: [String(i + 1)],
      checked: current === day,
      onSelect: () => void actions.setDue(ids, day),
    };
  });
  if (onPickDate) {
    entries.push({
      id: "pick",
      label: "Pick another date...",
      icon: <PencilSimple size={14} aria-hidden />,
      onSelect: onPickDate,
    });
  }
  if (tasks.some((t) => dueDay(t))) {
    entries.push({
      id: "clear",
      label: "Remove due date",
      icon: <X size={14} aria-hidden />,
      separated: true,
      onSelect: () => void actions.setDue(ids, ""),
    });
  }
  return { title: "Set due date", entries };
}

export function taskMenuPage(
  tasks: Task[],
  projects: Project[],
  actions: TaskActions,
  page?: TaskMenuPageId
): MenuPage {
  const ids = tasks.map((t) => t.id);
  const single = tasks.length === 1 ? tasks[0] : null;
  const ui = useTaskUi.getState();
  const pages: Record<TaskMenuPageId, MenuPage> = {
    status: statusPage(tasks, actions),
    priority: priorityPage(tasks, actions),
    project: projectPage(tasks, projects, actions),
    // The full form has the calendar, and it edits one task.
    due: duePage(tasks, actions, single ? () => ui.openEdit(single.id) : undefined),
  };
  if (page) return pages[page];

  const status = shared(tasks, (t) => t.status);
  const urgency = shared(tasks, (t) => t.urgency);
  const project = single?.projectId ? projects.find((p) => p.id === single.projectId) : undefined;

  const entries: MenuEntry[] = [];
  if (single) {
    entries.push(
      {
        id: "open",
        label: "Open",
        icon: <ArrowUpRight size={14} aria-hidden />,
        keys: ["Enter"],
        onSelect: () => ui.openDetail(single.id),
      },
      {
        id: "start",
        label: "Start timer",
        icon: <Play size={14} aria-hidden />,
        keys: ["T"],
        disabled: single.status === "done",
        onSelect: () => void actions.startTimer(single.id),
      },
      {
        id: "edit",
        label: "Edit...",
        icon: <PencilSimple size={14} aria-hidden />,
        keys: ["E"],
        onSelect: () => ui.openEdit(single.id),
      }
    );
  }
  entries.push(
    {
      id: "status",
      label: "Status",
      separated: true,
      icon: status ? <StatusIcon status={status} size={14} /> : <StatusIcon status="todo" size={14} />,
      detail: status ? STATUS_LABELS[status] : "Mixed",
      keys: ["S"],
      submenu: pages.status,
    },
    {
      id: "priority",
      label: "Priority",
      icon: <PriorityIcon urgency={urgency ?? "low"} size={14} />,
      detail: urgency ? PRIORITY_LABELS[urgency] : "Mixed",
      keys: ["P"],
      submenu: pages.priority,
    },
    {
      id: "project",
      label: "Project",
      icon: project ? <ProjectMark project={project} size={16} /> : <FolderOpen size={14} aria-hidden />,
      detail: project?.name,
      keys: ["Shift", "P"],
      submenu: pages.project,
    },
    {
      id: "due",
      label: "Due date",
      icon: <CalendarBlank size={14} aria-hidden />,
      detail: single ? describeDue(single)?.label : undefined,
      keys: ["Shift", "D"],
      submenu: pages.due,
    },
    {
      id: "archive",
      label: "Archive",
      icon: <Archive size={14} aria-hidden />,
      keys: ["#"],
      separated: true,
      onSelect: () => {
        ui.clearSelection();
        void actions.archive(ids);
      },
    },
    {
      id: "delete",
      label: "Delete...",
      icon: <Trash size={14} aria-hidden />,
      keys: ["Delete"],
      danger: true,
      onSelect: () => ui.requestDelete(ids),
    }
  );
  return { entries };
}
