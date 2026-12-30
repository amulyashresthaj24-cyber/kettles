# Changelog

## [Unreleased]

## [1.1.14] - 2026-12-30

### Fixed

- The companion extension notifies about a missing timer once per local day, even when the workday crosses UTC midnight.
- Tags chosen in the companion extension stay on the hours after the draft is given a task.
- A shared report keeps hours whose companion tags never landed on the task.
- A report tag filter still finds the hours when the companion tag and the task tag differ only by case.
- The report tag menu shows the selected tag, and the Tags tab counts those hours together, when the spellings differ only by case.
- Starting a draft timer in the app now reaches the server, so the companion extension cannot open a second timer beside it.
- Expired drafts are removed while the app stays open, not only on a full reload.
- A saved draft no longer blocks the next timer as if a clock were still open.
- PDF and Excel exports name the billed filter when the report is limited to billed or unbilled hours.
- Reviewing a saved draft waits if another timer is already open, including when that draft never stored an end time.
- Starting a timer, classifying a draft, creating a task, or starting from the companion no longer uses an archived project.
- Two reminders added in the same moment keep separate ids, so editing one does not change the other.
- Clearing the break-reminder interval no longer saves 0 while the mascot still waits 45 minutes.
- Calendar list and week views no longer show noon on a task that only has a due day.
- Settings no longer offers Auto-start breaks, which never started a break.
- A report link to a deleted project, client, or tag no longer hides every hour behind an unnamed filter.
- Opening logs for an archived project keeps that project's name on the report filter.
- The report and shared report say the completed-task count is done work that has time in the period.
- Adding a task no longer starts on an archived project, including from the tasks filter and an archived project's page.
- Copying an invoice draft uses the same prepared date as the preview.
- A copied report link stays on the site the user is already signed in to.
- PDF and Excel downloads include the active filters in the filename.
- A pet note saved with no live project becomes a task with no project, instead of failing.
- Starting a timer from the companion checks the project again, so a project archived while the popup stayed open cannot take the new hours.
- A failed share-list load no longer says there are no share links.
- Signing out waits until unsaved settings reach the server, so those edits are not dropped.
- A revoked or expired share link no longer keeps showing the last report.
- A share password typed with a leading or trailing space still unlocks the report.
- A share lockout says the viewer tried too many times, instead of calling the link unavailable.
- Clearing the billed-through date field no longer reopens invoiced time. Use Clear for that.
- Logging a timer after changing Started or Ended keeps that clock window on the timesheet.
- The finish sheet names the session day when the hours were not all today.
- Saving a paused timer from the report time log keeps the worked hours instead of the longer clock window.
- Saving a reminder edit with no time now says to pick a time.
- Finishing or logging from the pet keeps a timer note that was typed and not saved.
- A note typed while the timer is still starting stays in the field after the server assigns the session id.
- The command palette can open a session that is waiting for review.
- Clearing the local cache waits until unsaved settings reach the server, so those edits are not dropped.
- Logging a session after the pet finished it no longer saves the same typed note twice.
- Signing out clears an unsaved timer note, so the next account does not see it.
- A note typed in the app stays on the hours when the companion ends that timer.
- Saving a draft or going back to the timer keeps a note typed on the finish sheet.
- A note saved on the timer stays on the hours when the companion ends that timer before the note reaches the server.
- Adding time from a report filtered to an archived project no longer logs those hours on a different project.
- A timer note deleted in the app stays deleted when the companion ends that timer before the delete reaches the server.
- Adding a task from a calendar filtered to one project starts that task on the same project.
- Adding time from a report filtered to one client no longer logs those hours on another client's project.
- Moving one time log to another project no longer moves the task when that task still has other logged hours.
- Saving a time log or adjusting a finish that ended the next day after the start clock no longer collapses those hours onto the start day.
- A timesheet row or Excel export names the end day when a session finished on a later day.
- Timesheet day groups and export dates follow the day a session ended, matching the report day totals.
- Adding a time log from a past or future report period starts the new entry on a day inside that period.
- Adding or renaming a client to a name that is already saved no longer claims the client was created or updated.
- Adding a time log just after midnight starts that hour yesterday, instead of rolling the end onto tomorrow.
- Saving a client refuses a rate the server will not accept, including while offline.
- Creating or editing a project refuses a negative budget before the save is queued.
- Starting a timer from the timer page follows the project's billable setting, the same way the task list and dashboard do.
- Saving an idle gap as a draft keeps the timer's billable setting, so those hours are not classified as internal by default.
- Creating or editing a task refuses a negative estimate before the save is queued.
- Saving a report time log without changing the description keeps each original note.
- The dashboard shows the project on a draft timer that was started without a task.
- Finishing a draft keeps the project and billing choice already on that timer.
- Pausing or resuming from the companion extension saves a working note first.
- Game Mode, analytics, reports, invoices, and shares leave out a finished draft that never stored a confirmed state.
- Reloading the app repairs that same finished draft before the pet or Analog day strip can count it.
- A report link with a broken period cursor opens the current week or month instead of an empty range.
- A report link for the year 2000 opens that year, and a year the calendar cannot represent stays on this year.
- A broken year link stays on this year instead of opening year 0.
- A leftover Finish link no longer finishes the next timer started on that page.
- The desktop app says when a system shortcut could not be registered.
- Reloading after an estimate alarm puts the extend and finish prompt back, and Resume can ring again.
- Opening Finish while the timer is already in review no longer finishes it again after Continue.
- A later Finish link on the same timer page still opens review.
- Going back from a paused timer's review stays paused, including after a reload.
- The name saved in onboarding shows in Settings, the sidebar, the dashboard, and invoice drafts.
- Reloading onboarding keeps the name saved on the first step instead of writing the old sign-in name back.
- A Finish link, draft save, or log no longer drops a note that was typed and not saved.
- Creating or updating a share link returns 400 for invalid JSON instead of 500.
- Opening the desktop app sends an unfinished account to onboarding instead of the dashboard.
- Reviewing an agent draft from the pet opens the timer so the hours can be named.
- Pet break reminders wait for the configured interval instead of firing in the first seconds of a timer.
- An invoice draft uses today's date when it is copied or emailed, even if the page stayed open overnight.
- The companion extension disables Start timer when there is no project, instead of ignoring the click.
- The companion extension still shows a live timer when that row has a leftover end time, and will not start a second one.
- A live timer with a leftover end time still blocks a second timer, including on the server.
- A share password that is too long says so, instead of calling it too short.
- Clearing the end time of an older confirmed session is refused even when that row never stored a state.
- Logging a finished timer still works after the task was deleted.
- The companion extension no longer resumes a timer waiting for review, rewrite its start time, or bank unclassified hours.
- Starting a timer checks the server first, so a clock opened in the extension or on another device is kept instead of running a second one.
- Reviewing a draft also checks for a timer already open on the server.
- The signed-in app refreshes sessions while it is open, so a timer paused or ended in the extension does not keep running on screen.
- A session refresh updates the open timer immediately, and a timer discarded on another device drops off even if it was still the open clock here.
- Retrying a timer create no longer reopens hours that were already confirmed.
- A session refresh no longer reopens a timer another device already confirmed, and overlapping refreshes no longer put an older clock back on screen.
- The companion extension reloads the timer before pause, resume, or end, and a confirmed session can no longer be reopened by a stale resume.
- Closing the companion popup saves a working note that was still waiting on the debounce.
- A timer waiting for review is labelled as review on the timer, Analog home, and the session banner.
- Tray Start Timer opens the timer when nothing is running, and Review Timer opens a session waiting to be logged.
- The dashboard and task detail no longer call a paused timer running.
- A failed desktop update check no longer says the install is up to date.
- Replacing a share link waits for recent edits to reach the server, and refuses if they have not.
- Reloading a running timer drops a leftover pause stamp, so Stop logs the real end instead of that old pause.
- A timer paused on reload because it ran too long, or because another timer was already open, is saved to the server instead of starting again on the next load.
- Restoring a project clears its completion day, matching a project moved back to active.
- A display name stays unchanged when the account name cannot be saved, so a reload does not bring the old name back over a new profile.
- Editing a time log puts the task name and project back if the hours themselves fail to save.
- A refused daily archive puts the finished work back and says so, instead of failing only in the console.
- Reviewing a draft waits until the open timer is finished or discarded, so that timer cannot keep counting off screen.
- Reviewing a draft waits until the hours are stored, so a refused save does not open an empty timer.
- A Finish link no longer retries forever after the server refuses to finish the timer.
- Confirming a timer shows the logged summary only after the hours are stored.
- Starting a timer while another one is already open says so, instead of blaming the connection.
- Turning share export on or off reports a failed save.
- A queued idle pause no longer reopens a gap another device already resolved.
- The desktop pet no longer says a timer is ready to review when finishing it was refused.
- The desktop pet and the site summary no longer say a note was saved when the server refused it.
- Failed saves now show an error instead of looking like they succeeded.
- A timer note stays in the box if the server refuses it, and a leftover note does not carry onto the next session.
- Logging a finished timer keeps a note that was typed but not added yet.
- Editing a timer note stays open if the server refuses the change.
- Starting another timer waits until a confirm, stop, or draft save has finished, so a refused close cannot leave two clocks open.
- The dashboard and calendar wait for the workspace load, and a failed load shows a retry instead of stale or empty hours.
- The desktop pet says so when confirming a timer is refused.
- Starting a timer while the last one is still saving says so, instead of blaming the connection.
- Settings waits for the workspace before listing projects or clients, and export waits too instead of downloading an empty backup.
- Report export and share wait for the workspace load, so a partial cache cannot be saved or linked as the full report.
- Invoice copy and mark billed wait for the workspace load, so hours are not closed against missing projects.
- A refused project description, tag, or visibility change puts the old value back and says so.
- Clearing a project description or a client's company, email, phone, or notes now sticks after a reload.
- A refused billed-through date, project rate, or calendar complete puts the old value back and says so.
- A session edit that the server refuses on reload now shows an error instead of failing only in the console.
- Clearing a time-log description now removes the note instead of leaving the old text.
- Saving a new project again after a logo upload fails can unlink the client chosen on the first save.
- The desktop pet no longer says a finish, estimate, or new task succeeded when the server refused it.
- A refused task tag change says so instead of failing only in the console.
- Confirming a draft says so when the task cannot be created or renamed.
- The logged summary says the task is completed only after that status is stored.
- Creating a share link still shows the URL when the clipboard copy fails.
- Creating a share link waits for recent edits to reach the server, and refuses if they have not.
- The desktop pet says so when a note, idle answer, agent-draft review, finish, or discard is refused.
- A pause or other timer edit stays put after a reload even when this device's clock is behind the server.
- Confirmed hours stay classified after their task is deleted, including older rows that never stored a draft flag.
- Stopping a classified timer still saves the hours if the task was deleted before the timer reached the server.
- Starting a timer, or adding a task, right after reconnecting waits until the offline parent has a server id instead of failing with an invalid id.
- Reloading Game Mode no longer drops XP and gold that were awarded before the task or session reached the server.
- A task, project, or client created offline stays on screen after a reload while its create is still queued.
- A Game Mode award that reaches the server after midnight stays on the day it was first granted.
- A reload keeps the Game Mode ledger, so the daily reward cap still counts awards the server has not stored yet.
- A session deleted on another device drops off this device even when another session was created at the same time.
- Loading the workspace waits for task, project, and client writes that are still on the wire.
- A task, project, or client edit stays queued until the server stores it, so a reload during that save no longer drops it.
- Reloading while a timer create is still on the wire no longer leaves a second copy of that timer, and a timer the server never stored is queued again.
- Retrying a create whose response was lost returns the row already stored instead of inserting a second one.
- A timer left running past the stale cap is paused on the server too, so another device stops counting that stretch.
- A note or pause added while a timer create is still on the wire stays after a reload, even when the duration still matches the server row.
- A shared report includes hours whose stored end time drifted away from the session column.
- A session duration edited in the stored record is used even when the duration column was left behind.
- Confirming, stopping, or adjusting a session keeps the repaired hours instead of putting a stale duration column back on screen.
- The calendar list no longer marks undated tasks, or finished tasks, as overdue.
- Report utilization and the daily chart cutoff count local calendar days, so a week that crosses a daylight-saving change is still seven days.
- Going back to the timer from a reviewed draft clears that draft's end time, so the hours stay on the timer instead of disappearing after a reload.
- Retrying onboarding after a failed save reuses the project and task already created instead of adding them again.
- Dashboard task counts leave out archived tasks.
- Retrying a draft confirm reuses the task already created for that draft.
- A shared report charts days, weekdays, hours, the time log, and exports in the owner's timezone.
- Confirming a timer that was saved as a draft keeps the original task instead of asking for a new one.
- Saving a classified timer as a draft keeps it classified, including after the task was deleted, and a reload no longer turns that timer back into an unclassified draft.
- Dashboard completed tasks are the ones finished today, even when they were due on another day.
- Retrying a manual time log after the hours failed to save reuses the task already created for that log.
- Confirming or stopping a paused timer keeps the pause as the end time, including after a long break.
- A legacy timer confirmed long after a pause still has its end pulled back to the logged duration.
- Saving a timer as a draft waits until an idle gap is resolved.
- Discarding a timer during idle recovery clears the idle prompt instead of leaving the rest of the app locked.
- Finish stays unavailable until an idle gap is resolved, and a Finish link opened during that gap still finishes after the answer.
- A shared report expires on the same local clock time after the chosen number of days, including across a daylight-saving change.
- Google Calendar keeps reading events past the first eight pages.
- Marking a project completed stamps the completion day, so it archives the next day like a finished task.
- Reloading Game Mode keeps XP and gold from an award that synced, even when a later retry is still waiting.
- A resolved idle gap stays resolved after a reload, even when this device still thought the pause had not been acknowledged.
- Adjusting a paused timer from the clock fields logs the worked time, not the break.
- Project billing counts hours that already carry a session billed-through cutoff.
- Saving a timer as a draft reports success only when the draft was actually stored.
- Stopping a timer clears the pause stamp on the server as well as on screen.
- A wardrobe save is not overwritten by a character reload that started earlier.
- Desktop idle pause and the timer shortcut read the live session instead of a stale render.
- A refused idle return no longer leaves the gap marked as answered on this device.
- The desktop agent bridge and Linux D-Bus stack use patched `tiny_http`, `zbus`, and `zvariant` releases.
- Confirming a timer draft waits until the task is stored, so a refused classify cannot bank unclassified hours.
- Deleting a project on the server copies its billed-through cutoff onto the closed hours, so those hours stay off the invoice.
- A Game Mode award retry still lands when the original day is more than a day old.
- A custom reward stays on screen if Game Mode reloads before the create returns.
- Google Calendar lists calendars past the first 250.
- Finish, confirm, and stop wait until a draft classify has landed, so a refused classify cannot strip the task off hours that were already closed.
- An agent draft, or a draft split off by idle recovery, stays on screen when the server refuses to store it.
- Mark billed keeps closing the rest of a loose invoice line when one hour's stamp is refused.
- A session list that hits the paging ceiling fails instead of dropping the older hours.
- Resuming a timer clears the pause stamp on the server, so a reload cannot put that old pause back on a running clock.
- Idle "Finish there" parks an unclassified draft instead of banking hours with no task.
- Idle "Finish there" grants the same Game Mode reward as confirming the timer.
- Game Mode no longer retries awards that already synced just because the bootstrap ledger stopped at the latest 100 rows.
- A finished task with no completion stamp still archives the next day.
- Clearing a task or session field on the server drops that key instead of storing an empty value.
- Saving a finished draft from the desktop pet opens the timer so the hours can be given a task.
- A refused resume puts the paused timer back, including the pause stamp.
- Stopping an unclassified draft no longer banks those hours.
- Stopping a timer keeps notes the server response left out.
- The desktop pet no longer says hours are logged when the timer is only waiting for review.
- A timer whose create never finished still uploads when another task started in the same millisecond.
- A refused discard or draft delete puts the timer back on screen.
- An estimate alarm stops ringing if the auto-pause is refused, and the completion can fire again.
- A timer edit still finds the row after a queued create remaps its id.
- Game Mode session awards use the repaired duration, not a stale column.
- A shared report still reads hours whose end lives only in JSONB after the dated page fills up.
- Creating a client that already exists stores the retry key on that row.
- Updating a missing task, project, or client returns 404 instead of 500.
- The owner's share list pages past the first 1,000 links.
- Finished tasks no longer sit under Overdue when the task list is grouped by due date.
- The report project filter hides a project archived by status alone.
- A failed Google Calendar connect no longer lands on Settings as if the link succeeded.
- A failed Google Calendar refresh clears the stale overlay and says the refresh failed.
- Onboarding waits for a successful profile read, so a failed check cannot create a second project and task.
- Saving a display name in Settings also updates the profile name Game Mode reads.
- Sign-in sends a first-time account to onboarding, including Google sign-in.
- Opening onboarding on an account that already has work no longer creates another starter project and task.
- Starting a timer waits for the workspace load, and a second open timer is paused instead of left running unseen.
- A reminder whose minute passed while the window was hidden still fires when the window comes back.
- Starting a timer retries moving a to-do task to doing if the first status write is refused.
- Reading a missing task, project, client, or session returns 404 instead of 500.
- Editing a reminder cannot create a second copy of the same text at the same time.
- A refused timer classify no longer deletes the hours just because the task or project is missing.
- A shared report no longer fails just because the account has many open timers, drafts, or older JSONB-only ends outside the period.
- A complete session read at the 50,000-row ceiling still drops hours deleted on another device.
- Updating a missing Game Mode reward returns 404 instead of 500.
- Google Calendar stops with an error instead of silently dropping events past the overlay ceiling.
- Analytics task counts leave out archived and deleted tasks.
- A Game Mode award retry that finds the hours already banked drops the local pending ledger row.
- The calendar list marks a task overdue from today, even after the list window has moved.
- Classifying a running draft keeps the billable choice already on that timer, and the header can change it.
- A pet note saved as a task uses the selected live project instead of the first project in the list.
- Invoice draft notes that did not fit say they are in Kettles, matching the copied draft.

### Changed

- The companion extension asks only for the open timer, so a reminder check or popup open no longer downloads every logged session.
- A companion reminder check no longer downloads every task and project. When a timer is running, it asks only for that timer's task and project.
- The wardrobe loads on demand, so `/character` does not ship that screen on first load.
- The project workspace loads the kanban board only when the Board tab is open.
- The projects list groups sessions by project once instead of scanning every hour for every project.
- The calendar groups Google events by day once instead of scanning the overlay for every cell.
- Budget alerts group sessions by project once instead of scanning every hour for every budgeted project.
- The report overview is the only tab that scans unbilled hours from before the period.
- Changing the report time-log sort no longer rebuilds the rest of the report.
- The dashboard classifies today, drafts, and the week in one pass over sessions.
- Timer search, the command palette, and drafts look up projects and tasks by id.
- Game Mode awards no longer scan every task and session to compute momentum.
- Task actions look up selected rows by id instead of scanning the list for each one.
- The timer counts open tasks once per task-list change.
- The dashboard and calendar show a loading state until the workspace arrives.

## [1.1.13] - 2026-12-23

Analog mode is redesigned around a kettle that heats up as you work.

### Added

- **The kettle.** In Analog, the timer and dashboard show a live kettle: cold with nothing running, boiling when the planned time is used up. It can be held still in Settings → Display.
- **Your day as a strip.** The Analog dashboard draws today in ten-minute segments, names the longest gap, and opens the time entry form with that gap filled in.
- The running timer says when the planned time ends.

### Changed

- **Analog.** New type, notched corners, still lifes on empty screens, and a printed receipt when a session is logged.
- **Desktop pet in Analog.** A small cat with the time under it. Pause and Finish appear when you point at it, and one click tucks it away. The sidebar cat works the same way.
- **Marketing site.** The public site is one LCD screen, and the old landing page is archived.

### Fixed

- Light mode and Analog no longer flash the dark theme while the app loads.

## [1.1.12] - 2026-12-22

Tasks are quicker to work through, from the keyboard or the mouse, and the whole app is more compact.

### Added

- **Task panel.** Clicking a task opens it in a side panel, with every property edited in place. The timer has its own Start button.
- **Selection.** Select several tasks and change status, priority, project, or due date together, or archive or delete them. Right-click opens the same actions.
- **Keyboard shortcuts.** Move, select, and edit tasks without the mouse, and press G then a letter to change page. `?` lists them all.
- **Display menu.** Tasks can be shown as a list or a board, with a choice of grouping and order.

### Changed

- **Spacing.** Dialogs, lists, the sidebar, and page margins are tighter. Dialogs no longer get their padding twice.
- **Timer page.** New layout, and discarding a session asks first.
- **Command palette.** It searches everything and acts on the selected task.
- Escape closes only the top popup, and an unfinished new task is kept until reload.
- Toasts sit at the bottom right on desktop.

### Fixed

- Clearing a task's due date, estimate, or description now saves.
- Report shares can be edited from the web app.

## [1.1.11] - 2026-12-21

Projects, Report, and Invoices now share one billing picture, and the sidebar is grouped by the day's work.

### Added

- **Projects home.** `/projects` is a client-grouped table with client, rate, tracked time, unbilled, and budget. Search covers project and client names. Filters cover client, missing rate, and archived. A billable project needs a client; an internal project can stay without one.
- **Project overview and settings.** Overview shows tracked, billable, unbilled, earned, budget, billed-through, and open tasks. Settings holds client, rate, budget, description, visibility, and tags.
- **Report billing review.** Report shows unbilled hours and unbilled earnings for the selected period. The Projects tab can switch to a Clients table. Missing rates and older unbilled time get owner-only warnings. PDF and Excel owner exports include the same unbilled totals.

### Changed

- **Sidebar.** Navigation is grouped into Today (Tasks, Timer, Reminders), Plan (Calendar, Projects, Dashboard), and Review (Report, Invoices, Drafts). Settings stays in the footer. The current section stays highlighted on nested routes such as `/projects/view`.
- **Invoice drafts.** Opening Invoices with `?client=` for a client who has no unbilled time leaves the draft unselected and hides Copy draft and Mark billed until another client is picked.

## [1.1.10] - 2026-12-20

The timer runs from task selection through pause and finish, and settings use the same denser layout.

### Added

- **Game Mode engine.** Progression, rewards, and character persistence are in the app and stay off unless Game Mode is enabled. This release has no Game Mode screen yet.

### Changed

- **Timer flow.** Pick a task from a grouped list, set duration, project, and billable, then start. Billable stays off by default. Pause is the main control while a session runs, and Finish asks whether to log the time or log it and mark the task done.
- **Finish dialog.** Log actions stay above the session AI notes.
- **Timer and settings layout.** Task rows, property rows, settings groups, and the session banner use tighter type, hairline borders, and compact switches. The countdown uses the app font.
- Toasts use the same raised surface, type, and status icons as the rest of the app. Warnings, errors, and Undo stay up longer, and the newest toast sits at the top of the stack.

## [1.1.9] - 2026-12-17

Menus, settings, and the marketing site land together, and the desktop app can name the site open in a browser while a timer runs.

### Added

- **Browser sites in personal app activity.** On the desktop app, an opted-in timer can record the hostname open in the browser (for example github.com) next to the focused app. The companion extension sends the hostname only. It stays on this PC, is not billed, and stays out of shared reports. The timer finish screen can copy those hostnames into a session note. Settings → Desktop has the switch, off until focused-app recording is on.
- **Features and pricing pages.** The marketing site is a homepage, a feature tour, and a pricing page. Pricing says Kettles is free during beta.
- **Grouped settings.** Settings is one list — Appearance, Focus, Desktop, Workspace, and Data — and each row opens its own screen. Old `?tab=` links still open the right screen.
- **Linux pet for local development.** The overlay's Win32 cursor and screen calls are Windows-only, click-through waits until the window is shown on other platforms, and on Linux the mascot follows the pointer through X11. The Windows app is unchanged.

### Changed

- Dropdowns in dialogs, the calendar, the timer, and report filters render on the document, above the dialog and below toasts. Page inset is 16px below 768px and 32px from there up. Phone rows keep their actions visible.
- The landing hero no longer fades out the bottoms of the cards, the phone menu stays on screen, and the FAQ matches the Windows app and PDF/Excel export.

## [1.1.8] - 2026-12-12

Faster, steadier and safer: the timer reacts on click, screens never sit on a spinner, every popup looks and behaves the same, and the backend and desktop app are locked down further.

### Changed

- **Timer:** start, pause, resume, finish and stop show at once and save in the background, in order; a refused save is undone with a message. Task, project and client edits are instant too.
- **Sessions sync incrementally:** a launch reads only what changed since last time, and sessions deleted on another device now disappear.
- **Popups:** all dialogs, sheets and the command palette share one modal (Escape, focus trap, scroll lock, consistent look). No more browser `confirm`/`prompt`; deleting a project says its tasks go too.
- **Motion and focus:** animations use the design tokens; every button gets a visible keyboard focus ring; hover no longer sticks on touch screens.
- **Lighter pages:** sign-in, onboarding and reminders load about 30 kB less.

### Fixed

- Pages stuck on loading placeholders forever when the first load failed; they now offer a retry and reload when the connection returns.
- Dialogs opened from a kanban card rendering squeezed inside the card.
- Saving local data on every change slowing the app, and a full storage breaking actions.

### Security

- Edge functions accept browser requests only from the site, local dev and the desktop app.
- Share-link password attempts are limited in the database.
- Tighter desktop permissions and content policy; `unsafe-eval` removed from the web policy; HSTS.
- Patched npm and Rust dependencies; CI now audits both.

## [1.1.3] - 2026-09-22

Desktop update that actually offers updates in the app.

### Added

- **Check for updates** in Settings → Timer & Theme, showing the installed version.

### Fixed

- The tray **Check for Updates…** item and the launch update check never ran — `DesktopUpdatePrompt` existed but was not mounted. Updates are offered (not force-installed) so a running timer is not killed.

## [1.1.2] - 2026-09-21

Desktop production release of work that landed on web after 1.1.1: billed-through invoicing, opt-in app-usage tracking, timer correctness, AI attribution, and budget alerts.

### Added

- **Billed-through date on projects.** Sessions that ended on or before the cutoff count as invoiced; later ones stay open. Reports can filter billed vs unbilled, and the date ships in PDF/Excel exports.
- **Opt-in desktop app-usage tracking.** While a timer is running, the shell can record the focused app locally. Off by default, never billed, shown on `/report` on desktop.
- **AI-assisted time attribution (agent tracking M3).** Sessions now report how much of their duration had an agent running, derived from `agentSegments`. Concurrent agents are merged into a single supervised stretch rather than counted twice, and the figure is clamped to the session's billed duration. Shows as an "AI-Assisted" KPI on `/report` and in the PDF and Excel exports, both only when an agent actually ran.
- Shared report links can disclose the AI-assisted split via a new `showAgentSplit` option, **off by default** — the payload carries no agent segments unless the owner opts in.
- **Dashboard budget alerts.** Projects at 80% or over surface as a banner on the dashboard (nothing renders while every budget is healthy). Uses the same lifetime health helpers as the project `BillingPanel` — 80% warning, 100% over — so the two surfaces cannot disagree. Archived projects are excluded.
- Session lifecycle test coverage (`store-sessions.test.ts`).

### Changed

- Self-hosted Urbanist + Geist Mono via `next/font`.
- Landing hero, bento, and privacy section polish.
- The report's "Budget Used %" divides *period* earnings by the *lifetime* budget, so a week-long filter made a nearly-spent budget look untouched. Relabelled "Budget (period)" in the table and "Budget Used % (this period)" in the Excel export. Budget health proper lives on the project page and now also on the dashboard when a budget needs attention.
- `GOOGLE_CALENDAR_ENABLED` reads `NEXT_PUBLIC_GOOGLE_CALENDAR_ENABLED` instead of being hardcoded. Still off unless explicitly set.

### Fixed

- **Resuming a session could bill time that was never worked.** `resumeSession` overwrote `startedAt` and left an older `resumedAt` from idle recovery in place. Resume now stamps `resumedAt` and leaves `startedAt` immutable.
- Rows already carrying a stale `resumedAt` are repaired on load and on rehydrate (`repairStaleResumedAt`).
- New sessions were never stamped with `timelineVersion`. `startSession` and `startDraftSession` now stamp the current version.
- **The timer was unusable offline.** Start, pause, resume, finish, stop, confirm and save-as-draft now route through `persistSessionPatch`, queueing to the sync engine when offline.
- Stopping a local-only or offline session left the row `running` with no `endedAt`.
- `freezeStaleRunning` measured staleness from `startedAt` rather than the current running stretch.
- Pet overlay glyphs, atlas previews, and keyboard focus.
- The share-link password is held in memory now; earlier `sessionStorage` values are cleared on load.

## [1.1.1] - 2026-08-20

Search and share polish, plus a CI gate on the web channel.

### Added

- `robots.txt` and `sitemap.xml` (both were 404 in production). App routes and token-gated share links are disallowed; landing and legal pages are indexable.
- Open Graph and Twitter card metadata, so shared links render a title, description, and dashboard preview instead of a bare URL.
- `.github/workflows/ci.yml` — lint, tests, version check, and a production build now gate every push and PR to `main`. Pushing to `main` auto-deploys to Vercel, and until now nothing checked it.

### Changed

- Site origin resolution moved to `src/lib/site-url.ts` and now reads `NEXT_PUBLIC_SITE_URL` first — the variable CI and `Docs/release.md` already set, which the root layout previously ignored. Always resolves to a public origin, so a dev `localhost` value can never leak into shipped metadata.
- QA screenshots (`.qa-*.png`) untracked from the repo root and gitignored.

## [1.1.0] - 2026-08-13

Production web + desktop release. Google sign-in is the login path. Calendar overlay stays off until Google brand verification.

### Added

- Sign in with Google (OpenID email/profile only). PKCE so the auth code exchange works on the web callback.
- Public Privacy Policy and Terms of Service, plus OAuth homepage data-use copy.
- Preferences sync across devices, without resetting people who already have settings.
- Google Calendar read-only overlay is built, then parked. Settings explains why. Sign-in is a separate Google client.
- Landing art, FAQ, and legal footer. Dead social and placeholder links removed.
- App-level error boundaries so a render crash does not white-screen the whole app.

### Changed

- Pet overlay atlas, speech hook (`#speechStack`), and desktop overlay window.
- Calendar week cells keep Google and local events in the same lane when overlay is on.
- Auth callback: cancel and provider errors return to `/auth` with a readable message. StrictMode does not burn the one-time code.

### Fixed

- Preference backfill no longer overwrites existing users.
- Landing claims that were not backed by the product.
- One `user_profiles` row per user.
- Edge APIs hardened. Next.js upgraded.

### Parked

- Google Calendar connect/select UI. Needs `calendar.readonly` brand verification. Flip `GOOGLE_CALENDAR_ENABLED` and restore Settings connect UI when Google approves.
