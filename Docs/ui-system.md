# UI system

Tokens (color, type, radius, motion) stay in `src/app/globals.css` and [`design.md`](design.md).
This page is the map from those tokens to components. New screens compose the
components. They do not restyle a `div` with a one-off background and border.

## Recipes

`src/components/ui/system.ts` is the class source.

| Recipe | Use |
|--------|-----|
| `panelClass()` | Raised section. Default padding is `p-xl`, radius is `rounded-lg` (16px). |
| `panelClass({ padding: "none" })` | Lists and tables that pad their own rows. |
| `panelClass({ padding: "md" \| "lg" \| "2xl" \| "4xl" })` | Tighter or roomier shells. |
| `panelClass({ tone: "danger" })` | Destructive groups, such as account deletion. |
| `panelClass({ tone: "inset" })` | Nested well. Prefer `Metric` for a number inside a panel. |
| `panelClass({ tone: "flat" })` | Surface that sits on the canvas, no border. |
| `panelClass({ interactive: true })` | Clickable card. Hover, focus ring, no shadow animation. |
| `ui.banner` | Running-timer callout. Gradient uses `--card-gradient-*`. |
| `ui.eyebrow` | 11px uppercase section label. |
| `ui.sectionTitle` | 17px settings heading. |
| `ui.title` | 15px panel heading. |
| `ui.body` | 13px secondary copy. |
| `ui.statValue` / `ui.statLabel` / `ui.statHint` | Numbers. Always `tabular-nums`. |
| `ui.rowAction` | Full-width action inside a panel. |

`panelClass` runs through `cn`, so a later padding or border class in `className` wins.

## Components

| Component | File | Job |
|-----------|------|-----|
| `Button` | `src/components/ui/button.tsx` | Every action. Variants: `primary`, `secondary`, `toolbar`, `ghost`, `subtle`, `filter`, `danger`. Sizes: `lg`, `default`, `sm`, `xs`, and the `icon` sizes. `loading` shows a spinner and blocks a second submit. Use `asChild` for links. |
| `Panel` | `src/components/ui/panel.tsx` | Section shell. Same classes as `panelClass`. |
| `Stat` | `src/components/ui/panel.tsx` | One number. `value-first` on the dashboard, `label-first` on reports. `tone="positive"` turns the number green. |
| `Metric` | `src/components/ui/panel.tsx` | Small inset number, three-up inside a panel. |
| `Field` | `src/components/ui/panel.tsx` | Label, control, hint or error. |
| `Card` | `src/components/ui/card.tsx` | Same surface as `Panel`, plus header, title, description, and footer slots. Variants: `default`, `raised`, `inset`, `interactive`. |
| `KpiCard` | `src/components/report/KpiCard.tsx` | Report KPI. It renders `Stat`. |
| `ReportCard` | `src/components/report/ReportCard.tsx` | Chart or table shell. It uses `panelClass` and keeps its own error boundary. |
| `Badge` | `src/components/ui/badge.tsx` | Status chip. Radius is `--radius-sm`. |
| `Input`, `Textarea`, `Select` | `src/components/ui/` | Text controls. Height 36px, radius `--radius-control`. |
| `Modal`, `ConfirmDialog` | `src/components/ui/` | Every popup. Confirm is for destructive confirms. |
| `Menu` | `src/components/ui/menu.tsx` | Row actions, right-click, pickers. Keyboard, submenus and filter built in. `PillSelect` uses it. |
| `Kbd` | `src/components/Kbd.tsx` | One shortcut, drawn as keys. |
| `StatusIcon`, `PriorityIcon`, `DueTag`, `CheckMark` | `src/components/TaskGlyphs.tsx` | How a task property looks everywhere. |
| Notification toasts | `src/components/ui/notification.tsx` | In-app confirmations and recoverable errors. Raised surface, tone icon, optional action. Bottom right on desktop, clear of page actions and panel headers; top on phones, clear of the tab bar. Three at a time. |
| `EmptyState` | `src/components/ui/empty-state.tsx` | Empty lists, with a next action. |
| `Skeleton` | `src/components/ui/skeleton.tsx` | Content that has not loaded. Full-page waits stay on `KettleLoader`. |

Buttons do not animate box-shadow. Motion stays on color, opacity, and transform, and durations stay on `--motion-fast` (120ms), `--motion-base` (180ms), and `--motion-slow` (240ms). Progress fills use `--motion-slower`.

## Where the shell is applied

| Surface | What it uses |
|---------|----------------|
| Dashboard | `Stat`, `Panel`, `Metric`, `ui.banner`, `ui.rowAction`, `Button` |
| Reports | `KpiCard` → `Stat`, `ReportCard` → `panelClass` |
| Invoices | `Stat`, `Panel`, `Button`, `Badge`, `EmptyState` |
| Settings | `panelClass()` on every settings group |
| Projects, tasks, archive | `panelClass()` on the list shell and empty state |
| Timer | `PageHeader`, `Panel` on the task list, session setup rail, running timer, details and notes, plus `Badge`, `Field`, `EmptyState` |
| Reminders | `panelClass()` on the delivery switch, composer, and list |
| Idle recovery, load errors, crashed sections | `panelClass()` |
| Project billing | Link into the invoice draft for that client |

In Analog, the dashboard, the running timer and the logged-session screen swap to `src/components/lcd/`. The page keeps the data and the actions, and passes them in. Everything else is restyled by `src/app/analog.css`.

Marketing pages (`src/components/marketing/`) keep their own `--k-*` tokens. Do not point them at `panelClass`.

## Task interactions

Lists, boards, the detail panel, the selection bar and the command palette share one layer:

| File | Holds |
|------|-------|
| `src/lib/task-ui.ts` | Which row has the cursor, which are selected, which overlay is open. Never saved |
| `src/lib/use-task-row.ts` | Props for a row or card: click opens, Ctrl+click selects, Shift+click extends, right-click opens the menu |
| `src/lib/use-task-keys.ts` | The keyboard for whichever list is on screen |
| `src/lib/use-task-actions.ts` | Every task action, for one or many, with its toast, undo and failure message |
| `src/components/TaskOverlays.tsx` | The menu, detail panel, edit form, delete confirm and selection bar. Mounted once in `AppShell` |

A new task action goes in `use-task-actions.ts` and `src/components/task-menu.tsx`, and in `src/lib/shortcuts.ts` if it has a key.

## Adding a screen

1. `PageLayout`, `PageHeader`, `PageContent`.
2. Numbers go in `Stat`. Groups go in `Panel`. Actions go in `Button`.
3. Empty, loading, and error are `EmptyState`, `Skeleton` or `WorkspaceLoading`, and `panelClass` with a retry.
4. Add the route to `src/lib/nav-items.ts`. Sidebar, MobileNav and the command palette read that list. Give it an icon in `src/components/nav-icons.ts`, and a G key in `src/lib/shortcuts.ts` if it earns one.
5. Read data through a pure function (`src/lib/invoice.ts`, `src/lib/report/data.ts`, `src/lib/billed.ts`) and index lists with `indexById` / `groupBy` from `src/lib/collections.ts`. Do not scan the whole workspace inside a row render.
