# Product quality plan: feel, states, security, stability

> Created 2026-12-10 from a read-only audit of the codebase. Line numbers are as of that date; re-check before editing.
> One phase = one branch/PR. Finish, verify and merge a phase before starting the next.
> Each phase ends with a ready-to-paste prompt for your AI agent.

## Status — implemented 2026-12-10 (branch `feat/product-quality`)

All phases are implemented. Backend deployed to production 2026-12-10:
both migrations applied (`supabase db push`) and all seven edge functions
deployed. Smoke-tested live: allowed origins are echoed, other origins get no
CORS header, unauthenticated reads get 401, the share endpoint boots with the
new throttle.

**Released 2026-12-12 as v1.1.8:** merged to `main` (web auto-deployed on Vercel; the first deploy of `9dbc763` failed on Vercel's side and the empty retry `05cbeab` deployed — same code), tagged `v1.1.8`, and `release.yml` published the signed desktop installer and updater feed (`latest.json` → 1.1.8). CI `verify` and `rust-audit` passed on `main`.

### Deploy steps (in this order)

1. `supabase db push` — two new migrations:
   `20261210000000_report_share_password_throttle.sql` (attempt table + two service-role functions) and
   `20261210000100_sessions_updated_at_index.sql` (index for incremental reads).
2. `npm run deploy:functions` — every function now wraps its handler in `withCors`; `sessions` serves `updatedSince`; `report-shares` counts password attempts in Postgres.
3. If preview deploys call the production functions, set the secret `CORS_ALLOWED_ORIGINS` (e.g. `https://kettles-*.vercel.app`). Without it only the production site, `localhost:3000` and the desktop app are allowed.
4. Desktop: rebuild the installer. Capabilities and CSP changed (`cargo check` passes; the packaged app was not run).

Order matters only for step 1 → 2 on `report-shares`, and even then the function falls back to its in-memory limit if the migration is missing.

### What changed, by phase

| Phase | Done | Key files |
|-------|------|-----------|
| 1 Timer lag | Start/pause/resume/finish/stop/confirm/draft/discard update the screen first and persist in an ordered per-entity write lane; refused writes roll back. Timer created before its server id exists hands its id over (`sessionAliases`). Task, project and client updates/deletes are optimistic too. The 1 s tick moved from `TimerPage` into `FocusRing`/`LiveDuration` via `useNow()`; banner and agent bar use it too. Whole-store `useApp()` calls replaced with `useShallow` (the AuthProvider one re-rendered every `useAuth` consumer on any store change). Pet status emits deduped. Daily archive no longer blocks `loadAll`. Persisted store writes are deduped, batched and never throw (`persist-storage.ts`) — they used to stringify every session on every `set`. | `src/lib/store/writes.ts`, `src/lib/store/slices/sessions.ts`, `src/lib/use-now.ts`, `src/lib/persist-storage.ts`, `src/app/timer/page.tsx` |
| 2 Security | Desktop: window/webview-create permissions removed, window mutations scoped to the pet window, `object-src 'none'` + `base-uri 'self'` in the CSP. Web: `unsafe-eval` removed, `object-src 'none'`, HSTS. Edge CORS is a per-request allowlist. Share-password limit counted in Postgres (IP hashed). `xlsx` moved to SheetJS 0.20.3; in-range npm and Rust patch updates (rustls, serde_json, url, tokio…: 22 → 11 Rust advisories). CI gates: `npm run audit:deps` and `cargo audit`, each with documented accepted advisories. | `src-tauri/capabilities/*`, `vercel.json`, `supabase/functions/_shared/cors.ts`, `scripts/audit-deps.mjs`, `src-tauri/.cargo/audit.toml` |
| 3 Stuck UI | A failed first load no longer leaves pages on skeletons forever: `WorkspaceLoading` shows a slow-load notice and an error with retry, and the workspace reloads itself when the connection returns. `KettleLoader` says when a wait runs long. Submit buttons use `Button loading`. Idle card has its own pending state instead of the global flag. Polls skip ticks while hidden. Sync badge shows a full local storage and uses tokens. | `src/components/WorkspaceLoading.tsx`, `src/components/KettleLoader.tsx`, `src/components/SyncStatusBadge.tsx` |
| 4 Popups | No `window.prompt/confirm` left (inline note editing; `ConfirmDialog` for project delete, which now says the project's tasks are deleted too). Add/Edit task and project modals, command palette, task sidebar, timer finish/alarm/notes overlays all built on `Modal` (new `palette` variant, `ariaLabel`, body scroll lock, shared border). | `src/components/ui/modal.tsx` + the listed components |
| 5 Hover/focus/motion | Raw durations mapped to `duration-fast/base/slow/slower`; `transition-all` replaced (one real width animation kept explicit); no animated hover shadows on buttons. One `:focus-visible` rule gives every plain button/link the app ring (130 had none). `hoverOnlyWhenSupported` stops sticky hover on touch. | `src/app/globals.css`, `tailwind.config.ts`, `src/components/ui/button.tsx` |
| 6 Load | Sessions sync incrementally (`updatedSince` + total count; full read on count mismatch or after 24 h). A full read now also drops sessions deleted on another device, which used to linger forever. Unused `lucide-react` and duplicate `framer-motion` removed (`motion/react`); marketing icons moved out of the app-wide icon barrel; `"sideEffects": ["*.css"]` lets webpack tree-shake app barrels. | `src/lib/store/session-sync.ts`, `supabase/functions/sessions/index.ts`, `package.json` |
| 7 Stability | Error boundaries around every report card, the project workspace and the timer's agent/idle widgets. Local-storage quota failures reported (store + sync queue). Store split into slices with an unchanged `useApp` API. Tests added for session actions, incremental sync, deferred storage, store model helpers, validators, CORS and the throttle (331 → 398). | `src/lib/store/*`, `src/components/ErrorBoundary.tsx` |

### Corrections to the plan above

- `ui/button.tsx` already had a `loading` prop; the gap was call sites not using it.
- `ui/icon.tsx` is built on Phosphor — Phosphor is the icon system, not a stray dependency. `lucide-react` was installed but never imported.
- "focus-visible in 8 files" undercounted: most primitives use the `.focus-ring` utility. Plain `<button>`s were the real gap.

### Measured (production build, First Load JS)

| Route | Before | After |
|-------|--------|-------|
| `/` (landing) | 198 kB | 198 kB |
| `/auth` | 230 kB | 196 kB |
| `/onboarding` | 230 kB | 194 kB |
| `/reminders` | 230 kB | 199 kB |
| `/timer` | 250 kB | 252 kB |
| `/dashboard` | 348 kB | 351 kB |
| `/report` | 361 kB | 364 kB |
| `/tasks` | 256 kB | 259 kB |

App pages grew 1–4 kB for the new loading, modal and sync code. Timer-click latency and re-render counts were not measured in a signed-in browser (see gaps).

### Known gaps

- Signed-in check (2026-12-10, owner's account, on localhost against production): timer start appeared on click (create 201, task → doing 200); pause, then a quick resume/pause, went out in click order; notes add and inline edit saved; finish dialog and notes sheet on `Modal`; discard removed the session server-side and locally; sync queue empty, no dead letters; incremental cursor persisted; report page charts rendered. Not clicked then: confirm/"Yes, I finished", project delete (command palette checked 2026-12-12 in the desktop build).
- Found during that check and fixed: dialogs opened from inside a dragged/transformed card (kanban delete confirm) rendered squeezed inside the card with no backdrop. `Modal` now renders through a portal into `<body>`, and tall dialogs scroll inside short windows.
- Seen during that check, not investigated: a "Couldn't start the timer" toast with two 400 responses, from a start on one of the account's existing tasks before testing began. A fresh task started fine. The start path's request is unchanged by this work; the likely cause is that task's server row (the sessions function returns 400 when the task or project id is not found or not owned). Worth a look on that task.
- Desktop (2026-12-12, local build with updater signing off, owner signed in): the main window loads and renders under the tightened CSP; pet mini-mode opens the "Agent Pet" overlay, which renders and receives status events from the main window with the narrowed capabilities; the command palette opens in the `palette` position and its "Go to Timer" command runs; the agent bridge detects a running Claude session. The real release goes through `release.yml` on a version tag and needs the updater key; not done here.
- 2026-12-12: `origin/main` (v1.1.7, Analog mode, quick wins) merged into this branch. Conflicts resolved by keeping main's colour/radius tokens with this branch's motion tokens; main's store tweaks (`analogMascot` default, "Untitled" fallbacks) ported into `src/lib/store/`; main's choice of `framer-motion` over `motion` kept. 403 tests, lint, types, build and both audits pass after the merge.
- Cleanup confirmed in production (2026-12-12, read-only query): the "QA test task (delete me)" task and its session no longer exist.
- The extra drafts on 2026-12-12 are `source: agent_run` drafts with agent segments (60 s, 588 s, 170 s), written by the desktop agent bridge while a Claude session ran and no timer was open. Existing behaviour; left for the owner to classify or discard.
- Live on production v1.1.8 (2026-12-12, owner signed in, throwaway "QA project (delete me)" + task): "Yes, I finished" returned to the picker on click, then banked the entry (PUT 200, confirmed) and only afterwards marked the task done (PUT 200). Project delete through the Projects list dialog removed the project and its task; the throwaway entry was then deleted. No test data remains.
- Found and fixed during that check: deleting any project whose tasks had logged time failed with "task_id does not belong to user" (the session ownership trigger re-validated a task the same delete was removing). Migration `20261212000100` re-checks a reference only when it changes. The delete dialogs said tasks "lose their project link"; they are deleted, and the wording now says so.
- Found and fixed (owner report): "Untitled task" entries were stand-ins for 3 time entries whose tasks had been deleted (the JSONB kept the old task id). Migration `20261212000000` clears the reference on task delete and cleaned the 3 rows; the app no longer invents stand-ins for deleted tasks. The 3 entries (25 min each, Diyo AI Studio, identical start 2026-09-22 12:35:34) look like one session saved three times by the old replay bug — kept, pending the owner's decision.
- `ProjectDetailsCard` is not rendered anywhere (dead code); its delete flow was fixed but is unreachable.
- Next 14 advisories remain (accepted in `scripts/audit-deps.mjs`: static export, no Next server). Clearing them is the Next 16 upgrade.
- Rust: `zip` (updater), `quick-xml` (notifications, plist) and `rkyv` need upstream Tauri releases; accepted with reasons in `src-tauri/.cargo/audit.toml`.
- Desktop IPC: Tauri v2 injects `__TAURI_INTERNALS__` regardless of `withGlobalTauri`, so turning that flag off would not stop an XSS from reaching IPC; protection is the CSP plus the scoped capabilities. Custom app commands are still callable from both windows.
- `TaskDetailSidebar` and the timer notes panel now dim the page behind them (shared sheet behaviour). Say if the notes panel should stay non-modal.

## How to run any phase

Paste this before the phase prompt:

```text
Read CLAUDE.md, AGENTS.md and Docs/product-quality-plan.md (this phase only). Before editing, list the exact files you'll touch and what you won't touch. Smallest change that meets the phase's "done". No unrelated refactors, no new dependencies unless the phase says so. After: npm run lint, npm test, npm run build. Report: files changed, how to verify by hand, known gaps.
```

## Phase order

| # | Phase | Why this order |
|---|-------|----------------|
| 0 | Baseline | You can't prove "faster" without a before number |
| 1 | Timer lag + instant actions | Biggest felt slowness; small, contained |
| 2 | Security (critical) | Real exposure; independent of UI work |
| 3 | Stuck-UI states | Needs Phase 1's pending/rollback pattern |
| 4 | Popup consistency | One modal primitive before restyling states |
| 5 | Hover, focus, motion | Pure styling; done after components are unified |
| 6 | Load performance | Bigger data-flow change; needs tests from 7.1 first |
| 7 | Stability + store split | Store split last, behind tests |

---

## Phase 0: Baseline (30 min, no code)

Record these before touching anything, then again after each phase:

| Metric | How | Before | After |
|--------|-----|--------|-------|
| Start/Pause/Stop click → UI change | Stopwatch or DevTools Performance, normal + "Slow 3G" throttling | | |
| /timer re-renders per second while running | React DevTools Profiler, "highlight updates" | | |
| Dashboard first meaningful paint | DevTools Performance, cold load | | |
| Landing JS size | `@next/bundle-analyzer` or `out/_next/static` size | | |
| Desktop: tray/pet IPC calls per second | log count in DesktopShell | | |

---

## Phase 1: Timer lag and instant actions

**What's wrong**

1. **Every timer action waits for the network before the UI moves.** `startSession` (`src/lib/store-supabase.ts:1168`), `pauseSession` (`:1456`) and `stopSession` (`:1767`) `await` the edge-function write, then `set()` state. The request timeout is 30 s (`src/lib/supabase.ts:227`), so on a slow connection the button can look dead for up to 30 s.
2. **The whole timer page re-renders every second.** `TimerPage` (`src/app/timer/page.tsx:147`, ~1400 lines) owns the 1 s `setTick` at `:261`, so every child, list and chart on the page reconciles each tick. `ActiveSessionBanner.tsx:30` and `AgentPresenceBar.tsx:60` repeat the pattern.
3. **Whole-store subscriptions.** `useApp()` with no selector in `ProjectWorkspace.tsx:73`, `lib/auth.tsx:36` and `app/onboarding/page.tsx:30` re-render on any store change, including session updates every tick.
4. **Shared `isLoading` flag.** Session actions toggle the global `isLoading`, so unrelated UI (e.g. `IdleRecoveryCard.tsx:24`) reacts to every timer click.
5. **Desktop pet IPC every second.** `syncPetStatus` (`DesktopShell.tsx:1101`) emits every second even when nothing changed. The tray push at `:818` already dedupes; the pet push doesn't.

**Done when**: Start/Pause/Resume/Stop change the UI in under 100 ms on Slow 3G; only the elapsed-time text re-renders each second on /timer; failed writes roll back with a visible message.

**Prompt**

```text
Phase 1 of Docs/product-quality-plan.md. Read Docs/agent-tracking-plan.md first (stopSession touches agent segments).
Step 1: add vitest coverage (node env, no jsdom) for the session actions' state transitions in store-supabase.ts, using the existing store-sessions.test.ts patterns. Commit tests before changing behavior.
Step 2: make startSession, pauseSession, resumeSession and stopSession optimistic: update local state first, then persist in the background through the existing writeEntity/sync-engine path. On a non-network failure, roll back to the previous state and surface the error through StoreErrorBridge. Remember the sessions edge function shallow-merges the data JSONB: send complete arrays. Don't use the global isLoading for these actions.
Step 3: move the 1-second tick out of TimerPage, ActiveSessionBanner and AgentPresenceBar into one small hook (useNow(1000)) used only by the leaf component that renders elapsed time. Elapsed time must be computed from timestamps, never from tick counts.
Step 4: replace the three whole-store useApp() calls with selectors (useShallow from zustand/react/shallow).
Step 5: in DesktopShell syncPetStatus, skip the emit when the payload is unchanged (same pattern as the tray push's lastTrayRef).
```

---

## Phase 2: Security (critical)

1. **Desktop IPC exposure.** `tauri.conf.json` has `withGlobalTauri: true` with `script-src 'unsafe-inline'`, so any XSS gets native IPC. `src/lib/desktop.ts` and `public/pet/pet.js` read `window.__TAURI__`. `capabilities/pet.json` also grants the **main** window webview/window-create permissions.
2. **Web CSP allows `'unsafe-eval'`** (`vercel.json`). A static export shouldn't need it. No HSTS header.
3. **Edge-function CORS is `*`** (`supabase/functions/_shared/cors.ts`).
4. **Share-password throttle is in memory** (`report-shares/index.ts:59`). It resets on cold start and isn't shared across instances.
5. **`xlsx@0.18.5`** is unmaintained with known CVEs (lower risk: used only to write). CI runs no `npm audit` / `cargo audit`.

Already solid (don't redo): RLS on all tables, pinned `search_path` on SECURITY DEFINER functions, hashed share tokens + PBKDF2 passwords, agent bridge token + Origin rejection + constant-time compare.

**Done when**: page scripts can't reach `window.__TAURI__` (or the exposure is documented and minimized), the CSP has no `unsafe-eval`, CORS is an allowlist, the throttle survives restarts, and CI fails on high-severity advisories.

**Prompt** (run as 2a–2e, one PR each)

```text
Phase 2a: Audit Tauri IPC exposure (withGlobalTauri: true + 'unsafe-inline'). Plan how to stop exposing window.__TAURI__ to page scripts: move src/lib/desktop.ts to @tauri-apps/api imports, and decide what public/pet/pet.js (plain JS, no bundler) needs. Check whether Tauri's build-time CSP hash injection lets us drop 'unsafe-inline'. Split capabilities so the main window doesn't inherit pet.json's create permissions unless it uses them. Report the plan before editing.
Phase 2b: Remove 'unsafe-eval' from vercel.json script-src and add Strict-Transport-Security. Serve out/ and confirm no CSP violations on /, /dashboard, /report, /share.
Phase 2c: Replace wildcard CORS in supabase/functions/_shared/cors.ts with an allowlist (prod domain, Vercel previews, http://localhost:3000, tauri://localhost, https://tauri.localhost). Echo the matching Origin, add Vary: Origin.
Phase 2d: Move report-share password-failure throttling from the in-memory Map to Postgres (new migration, RLS on, service-role only). Same limits and responses. Add a vitest for the throttle logic.
Phase 2e: Replace xlsx@0.18.5 with the current SheetJS CDN release or exceljs, keeping export output identical. Add npm audit --audit-level=high and cargo audit to .github/workflows/ci.yml.
```

---

## Phase 3: Stuck-UI states

**The rule**: every async action has `idle → pending → success | error`; every data screen has `loading | empty | error | offline | ready`. Nothing waits silently.

**What's wrong**

1. **No standard "pending" button.** Async clicks give no feedback, and nothing stops double-submits. `ui/button.tsx` has no `loading` state.
2. **Loaders without an exit.** A 30 s request timeout means spinners can hang that long with no "still working / retry" escape. Check `AuthGuard` + `lib/auth.tsx` (loading starts `true`), `loadAll`, report/share loads.
3. **Inconsistent loading/empty states.** `KettleLoader` is used in 10 files, `ui/skeleton` in 4 and `ui/empty-state` in 1. Most screens either spin or show nothing.
4. **Offline/sync status is easy to miss.** `SyncStatusBadge` and `SyncReconnectNotifier` exist; verify queued writes and dead letters are visible where the user is working.
5. **Background polls run while hidden.** `Dashboard.tsx:181` and `report/page.tsx:170` poll every 15 s regardless of tab visibility.

**Done when**: every async button shows pending and blocks double-submit; any loader older than ~8 s shows a retry; each route has a defined skeleton + empty + error state; polls pause while hidden.

**Prompt**

```text
Phase 3 of Docs/product-quality-plan.md. First, audit only: for every route under src/app and every async action in src/components, list loading / empty / error / offline / pending handling in a table (file, state, what the user sees now, gap). Show me the table before fixing.
Then: add a loading prop to src/components/ui/button.tsx (spinner + aria-busy + disabled, no layout shift) and use it on every async action. Add a "taking longer than expected — Retry" state to loaders after ~8s. Use ui/skeleton for content areas, KettleLoader only for full-page auth/boot, ui/empty-state for empty lists. Pause the 15s polls in Dashboard.tsx and report/page.tsx while document.hidden. Use tokens only, no new components unless a pattern repeats 3+ times.
```

---

## Phase 4: Popup consistency

**What's wrong**

1. **Native browser dialogs**: `window.prompt` for editing notes (`timer/page.tsx:1151`), `confirm()` for deleting projects (`ProjectDetailsCard.tsx:59`). They are unstyled and block the main thread.
2. **Hand-rolled overlays** (`fixed inset-0`) instead of `ui/modal.tsx`: `AddTaskModal`, `AddProjectModal`, `EditProjectModal`, `CommandPalette`, `TaskDetailSidebar`, the timer page overlay, and the `AppShell` backdrop. Each has its own backdrop, radius (`rounded-md/lg/xl/[8px]` all present), shadow and animation.
3. **Accessibility drift**: only 6 files set `role="dialog"`/`aria-modal`; only 5 use `useFocusTrap`.
4. **Toasts**: `ui/notification` is used in 19 files; confirm one placement, duration and stacking rule.

**Done when**: zero native `prompt/confirm/alert`; every popup is built on `ui/modal` or one shared sheet/panel primitive, with the same backdrop, radius, shadow token, enter/exit motion, Esc to close, focus trap, scroll lock and `aria-modal`.

**Prompt**

```text
Phase 4 of Docs/product-quality-plan.md. Replace window.prompt in src/app/timer/page.tsx and confirm() in ProjectDetailsCard.tsx with ui/modal and ui/confirm-dialog. Then migrate AddTaskModal, AddProjectModal, EditProjectModal, CommandPalette, TaskDetailSidebar and the timer page overlay onto ui/modal, or one shared side-sheet primitive for TaskDetailSidebar if a modal doesn't fit. Every popup: same backdrop token, radius token, shadow token, motion per Docs/design.md (200–260ms, transform/opacity only), Esc closes, useFocusTrap, body scroll lock, role="dialog" + aria-modal + labelled title. Behavior and fields stay identical. List every popup before/after in the report.
```

---

## Phase 5: Hover, focus and motion

**What's wrong**

1. **Durations ignore the motion tokens.** `Docs/design.md` sets 120/180/240 ms ("never exceed 300ms"). The code uses `duration-500` ×18, `duration-300` ×15, plus `700` and `1000`.
2. **Hover animates `box-shadow`** (e.g. `ui/button.tsx` `hover:shadow-md`). The design doc says transform/opacity only.
3. **Keyboard focus is mostly invisible.** `focus-visible` appears in 8 files; `hover:` appears in 46.
4. **Sticky hover on touch**: hover styles fire on tap on touch screens.

**Done when**: every interactive component has rest / hover / active / focus-visible / disabled / loading (and selected where relevant) states from tokens; no duration over 300 ms outside the marketing site; hover is gated to pointer devices.

**Prompt**

```text
Phase 5 of Docs/product-quality-plan.md. Read Docs/design.md section 8 (Motion). Add Tailwind duration/easing utilities mapped to --motion-fast/base/slow and --ease-*, then replace raw duration-300/500/700/1000 in app UI (leave src/components/marketing alone unless it breaks the rules). Remove box-shadow transitions on hover; use color/opacity/transform. Add a focus-visible ring (token-based) to ui/button, ui/input, ui/select, task rows, sidebar items and every clickable card. Enable Tailwind's hoverOnlyWhenSupported so hover doesn't stick on touch. Output a checklist of interactive components with which states each now has.
```

---

## Phase 6: Load performance

1. **`loadAll` downloads every session ever** (`store-supabase.ts:2113`), paged 1000 at a time sequentially up to 50k rows (`_shared/paging.ts`). Startup slows as history grows.
2. **Duplicate libraries on the landing page**: `lucide-react` and `@phosphor-icons/react` (against the project icon rule), plus both `framer-motion` and `motion`.

**Done when**: startup fetches only recent or changed sessions; the landing bundle drops the duplicate libraries; Phase 0 numbers improve.

**Prompt**

```text
Phase 6 of Docs/product-quality-plan.md. Requires Phase 7.1 tests merged first.
6a: Design incremental session sync: the sessions edge function accepts updated_since; the client stores its last sync time and merges deltas (or loads recent sessions first and lazy-loads older ones for /report). Write the plan first, including how deletes, the offline queue and pending deletes stay correct.
6b: Remove lucide-react and @phosphor-icons/react by moving the needed icons into src/components/ui/icon.tsx; consolidate framer-motion and motion into one package. Report bundle size before/after.
```

---

## Phase 7: Stability

1. **Tests on the riskiest pure logic**: session merge (`mergeSessionLists`, `freezeStaleRunning`, `repairStaleResumedAt`) and `supabase/functions/_shared/validators.ts`.
2. **Failure modes**: localStorage `QuotaExceededError` in `sync-engine.ts`; one crashing widget (pet, chart, workspace) blanking the whole page because there are no component error boundaries; dead letters piling up unseen.
3. **Store split**: `store-supabase.ts` is ~2470 lines. Split into slices **last**, behind the tests, with no API change.

**Prompt**

```text
Phase 7.1: Add vitest (node env, no jsdom) coverage for mergeSessionLists, freezeStaleRunning, repairStaleResumedAt in store-supabase.ts and for supabase/functions/_shared/validators.ts. Extract pure functions only if needed to test them, with no behavior change.
Phase 7.2: Audit failure paths and report ranked findings before fixing: localStorage quota errors in sync-engine.ts, missing component error boundaries around pet/charts/workspace, and what the user sees when dead letters pile up.
Phase 7.3 (last): REFACTOR only. Split store-supabase.ts into Zustand slices (tasks, projects, clients, sessions, agent). The public useApp API stays identical; all tests pass unchanged.
```

---

## After every phase

- Re-run the Phase 0 table.
- Run `/code-review` (and `/security-review` for Phase 2) in Claude Code.
- Update this file: mark the phase done with the date and PR link.

| Phase | Status | PR |
|-------|--------|----|
| 0 | Done 2026-12-10 (bundle + test baseline) | — |
| 1 | Done 2026-12-10 | — |
| 2a–2e | Done, deployed 2026-12-10 | — |
| 3 | Done 2026-12-10 | — |
| 4 | Done 2026-12-10 | — |
| 5 | Done 2026-12-10 | — |
| 6 | Done, deployed 2026-12-10 | — |
| 7 | Done 2026-12-10 | — |
