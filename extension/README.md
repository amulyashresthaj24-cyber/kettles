# Kettles Companion Extension

Manifest V3 Chrome extension. Version 0.2.0, unpacked only — not on the Chrome Web Store.

## What this is

A **remote control and awareness surface** for a Kettles account you are already signed into somewhere else. It borrows the browser session from an open Kettles tab and talks to the Kettles edge functions directly.

It is deliberately not a second Kettles client. It has no local store, no offline queue, no sync engine, and no cache — every popup open refetches tasks, projects, and the open timer. If the network is down, the popup shows an error rather than a stale workspace.

**Use the web app or the desktop app for real work.** The extension covers the case where you are working in the browser, away from Kettles, and want to see or nudge the timer without switching tabs.

| | Extension | Web app | Desktop app |
|---|---|---|---|
| Timer control | start / pause / resume / end classified hours | full | full + mini-timer window |
| Task + project editing | tags only | full | full |
| Notes | one note slot per session | full | full |
| Offline | none | sync engine | sync engine |
| Reminders | local Chrome notifications | in-app | in-app + OS |

## What it does

Read:

- Current active session, elapsed time, and state.
- Active task, project, billable/internal status, and task/project tags.
- All tags across your tasks and projects.

Write:

- Start a session on a selected project, pause, resume, and end it. A timer waiting for review, an idle gap, or a draft that still needs a task is left for the Kettles app. Resume keeps the original start time.
- Add a tag to the active task.
- Save a single working note on the active session. The extension owns exactly one note slot and overwrites it each save — it does not append to your note history.

Optional, off until you turn it on in extension settings:

- Share the open site with the desktop app. While Kettles is running, the extension posts the **hostname** of the active tab to the local app (`127.0.0.1`, ports 41999–42010). Paths, queries, titles, and anything you type are not sent. The desktop app files that hostname onto the focused-app history for a running timer, and only when site tracking is also on in Settings.

Notify — local Chrome notifications for:

- long-running sessions
- no active session during configured work hours
- active task tags outside your selected working tags

## Load locally

1. Open Chrome and go to `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select this `extension` folder.

## Connect to Kettles

1. Open Kettles in a Chrome tab.
2. Sign in to Kettles.
3. Open the extension popup.
4. Click `Connect from Kettles tab`.

The extension runs a one-shot script in that tab, reads the Supabase `sb-*-auth-token` entry out of `localStorage`, and stores the **access token** in `chrome.storage.local`.

## Known limits

These are current V1 boundaries, not bugs to be surprised by:

- **Localhost, Supabase, and the desktop app.** `host_permissions` covers `http://localhost:3000/*`, `https://*.supabase.co/*`, and `http://127.0.0.1` ports 41999–42010 so site sharing can reach Kettles. Pointing the extension at a deployed Kettles origin requires adding that origin to the manifest and reloading the extension. Changing only the app URL in settings is not enough.
- **No token refresh.** Only the access token is stored — not the refresh token. `connect.js` reads `expires_at` but nothing persists or checks it. When the token expires, requests start returning 401 and you get a "Kettles needs reconnecting" notification. Reconnecting from a signed-in tab is the only recovery.
- **Token at rest.** `chrome.storage.local` is not encrypted. Anything with access to the Chrome profile can read the token until it expires. Treat this as you would a session cookie.
- **Reminders drift.** Scheduling is local via `chrome.alarms`, clamped to a 5-minute minimum (default 25). Chrome throttles alarms for suspended service workers, so reminders are approximate, not scheduled events.
- **Reminder ticks stay small.** `runReminderCheck` asks only for the open timer. When a timer is running, it then asks for that timer's task and project. It does not download the task list, the project list, or the rest of the session history. The popup still loads the full task and project lists, because starting a timer and listing tags need them.
- **Dark only.** The popup and options pages do not follow the Kettles light theme.
- **No conflict handling.** Session writes are last-write-wins against the server. Ending a session in the extension while the desktop app has the same session open will produce whichever write lands second.

## Settings

Open extension settings to configure:

- Share the open site with the desktop app
- Kettles app URL
- notification toggles
- reminder interval
- workday start/end
- selected working tags

The extension UI follows the Kettles design system: tonal surfaces, blue accent, compact task-first layout, and the fan brand mark.
