import {
  Archive,
  Bell,
  CalendarBlank,
  ChartBar,
  CheckSquare,
  FolderOpen,
  Gear,
  Receipt,
  SquaresFour,
  Timer,
  type PhosphorIcon,
} from "@/components/ui/icon";

/** One icon per route, shared by the sidebar and the command palette. */
export const NAV_ICONS: Record<string, PhosphorIcon | undefined> = {
  "/dashboard": SquaresFour,
  "/tasks": CheckSquare,
  "/timer": Timer,
  "/calendar": CalendarBlank,
  "/drafts": Archive,
  "/reminders": Bell,
  "/projects": FolderOpen,
  "/report": ChartBar,
  "/invoices": Receipt,
  "/settings": Gear,
};
