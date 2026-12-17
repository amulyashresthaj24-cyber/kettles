# Browser activity on the desktop

Personal app activity already records which program is in front while a timer is running. A browser used to show up as Chrome for the whole stretch. This adds the **site** to that same local history, and only where it helps a flow the timer already has.

The record stays on this PC. It is not billed, not exported, and not included in a shared report. Page addresses, queries, titles, and anything typed are not stored.

## What gets stored

| In front | Stored |
|---|---|
| VS Code, Slack, Figma | The executable name, as before |
| Chrome on `https://github.com/org/repo?token=…` | `chrome.exe` and `github.com` |
| Chrome on `http://localhost:3000/timer` | `chrome.exe` and `localhost:3000` |
| A new tab, or the extension has not reported | `chrome.exe` only |
| Anything, when the setting is off | Nothing |

`www.` is folded in, so `www.github.com` and `github.com` are one site. A port is kept for localhost and IP addresses, where it tells two local apps apart. A public site drops the port.

A site report expires after three minutes without a refresh from the extension. It is attached only while a browser is the focused app. One companion can fill in a browser that identifies itself differently (Brave often looks like Chrome). Two browsers reporting at once are not guessed.

## How it reaches the desktop app

The Windows shell already polls the foreground executable every two seconds while a timer is running and the setting is on. It does not read window titles.

The companion extension, with **Share the open site** on, posts the hostname to the existing loopback listener (`127.0.0.1`, ports 41999–42010):

```
GET  /v1/health
POST /v1/browser/focus   { "browserExe": "chrome.exe", "host": "github.com" }
```

Ordinary web pages are rejected because they send an `https://` Origin. The extension's `chrome-extension://` origin is accepted on this route only. Agent leases still require the bridge token and no Origin at all. The extension cannot read that token. Site posts are ignored until **Include the website** is on in the desktop settings.

## Where it shows up

These are the flows the site list is for.

1. **While the timer is running.** Under the pause and finish controls, the current site is named (`In the browser · github.com`). If a browser is focused and nothing has been reported, the line says so, which is the hint to turn the extension switch on.
2. **When the session is finished.** The finish sheet lists the sites from that session. **Add sites to this note** writes the hostnames into the session note the report already keeps. Leaving the button alone keeps them on this PC only. The logged-session line uses the same list when it has nothing more specific to say.
3. **Dashboard and report.** The existing app card splits browser time by site, so a block of Chrome becomes `github.com` and `mail.google.com`. App names stay as they were.
4. **Settings → Personal app activity.** Both switches start off. Site tracking waits until focused-app recording is on. **Clear local history** deletes apps and sites together.

## Trying it without Windows

The foreground poll is Windows-only. The rules and the companion's HTTP contract run anywhere:

```bash
npm test
npm run browser-usage:harness
```

The test bench listens on `127.0.0.1:41999` (or the next free port through 42010). Focus an app, paste a tab address, and advance the clock. The stored column is the hostname. `npm run browser-usage:harness -- --check` replays a fixed session and exits with an error if a path or query survived.

The bench page is allowed to post to itself so the buttons work. Any other website origin is rejected, same as the desktop app. The companion's `chrome-extension://` origin is accepted.

Load the unpacked extension, turn on **Share the open site**, and **Check desktop app**. It finds the bench the same way it finds Kettles.

The executable spec for the recorder is `scripts/browser-usage/model.mjs`. `src-tauri/src/app_usage.rs` follows it, and both have the same workday fixture.
