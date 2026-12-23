# Kettles Analog mode — design spec

> **Status:** built (2026-12-03), redesigned 2026-12-22. The first version is in `_archive/analog-v1/` and git `885829d`.
> **What it is:** an opt-in display mode. The whole app draws in one ink color on one screen color, like a single-color LCD.
> **Read first:** [`Docs/design.md`](../design.md). This doc only lists what Analog changes. Everything not mentioned here keeps the normal rules.
> **Shared Day/Night endpoints:** [LCD palette](../../public/pet/globals.css), imported by the application and the desktop pet.
> **Styles:** [`src/app/analog.css`](../../src/app/analog.css) holds all of it. No hex values in components, same as always.

---

## 1. The idea

The app as one appliance on the kitchen counter. One ink on one screen, like an oven timer or a kitchen scale, and a kettle that shows how the session is going.

**Rules**

1. **One hue.** Nothing uses a second hue: not projects, not status, not charts.
2. **Two values.** The mode is defined by `screen` and `ink`. Every other color is ink mixed into screen.
3. **Night is a swap.** In dark mode, ink becomes the screen and the screen becomes the ink.
4. **Selection is inverse video.** Selected or primary things are an ink block with screen-colored text.
5. **One dark slab per screen: the hob** (`.lcd-hob`). Whatever is live sits on it. It stays dark at Night, because a pale slab that size lights the room.
6. **The kettle is an instrument.** Cold with nothing running, warmer as the plan is used, a rattling lid in the last fifth, a full boil when the plan is up. Never heat it for decoration.
7. **Time is drawn.** The day is a strip of ten-minute segments. The unlit ones matter most.
8. **On the grid.** Lines are 2px, corners are notched, pixel type is set in whole multiples of its grid.
9. **Never color alone.** Meaning comes from labels, icons, patterns and inversion.
10. **Quiet companions.** The cat is small, holds still, and tucks away with one click.

---

## 2. Turning it on

Analog is a **modifier, not a third theme**. Light/dark stays as it is, and Analog sits on top:

| User setting | Result |
|---|---|
| Light + Analog | **Day** panel: dark ink on a pale screen |
| Dark + Analog | **Night** panel: pale ink on a dark screen |

**Why a modifier:** `data-theme` keeps its `"light" | "dark"` values, so everything that reads it keeps working without changes (for example [`BrandMark.tsx:27`](../../src/components/BrandMark.tsx)).

**Wiring**

| Piece | Where | What |
|---|---|---|
| Attribute | `<html data-analog>` | Present = on. Removed = off. Set beside `data-theme`. |
| Storage | `localStorage["flowmate-analog"] = "on"` | Per device, like `flowmate-theme`. Not synced in preferences. |
| Sync | `flowmate-theme-changed` event | Reuse the existing event so open views update together. |
| First paint | [`first-paint.ts`](../../src/lib/first-paint.ts) | An inline script sets `data-theme` and `data-analog` before anything is drawn. |
| Apply | [`AppShell.tsx`](../../src/components/AppShell.tsx) | Keeps both attributes in step after that. |
| Hold still | `localStorage["flowmate-analog-still"] = "on"` | Settings → Display. The kettle draws one frame, as it does for `prefers-reduced-motion`. |
| Sidebar cat | `localStorage["flowmate-analog-cat-tucked"] = "on"` | Tucked away, all but the ears and eyes. |
| Control | Settings → Display ([`settings/page.tsx`](../../src/app/settings/page.tsx)) | The first row is the Analog switch. Appearance is a Light/Dark control under it, and a sample timer sits below those two choices. |

**Settings copy**
- Label: `Analog display`
- Help: `One color, like a kitchen timer. The kettle heats up as you work. Works with light and dark.`

---

## 3. Color

### 3.1 The two values

| | Day (light + Analog) | Night (dark + Analog) |
|---|---|---|
| Screen | `#D3DCE1` | `#0B1B2C` |
| Ink | `#0B1B2C` | `#D3DCE1` |

The hue sits around 210°, the same family as the Kettles accent blue, so Analog still reads as Kettles. To add more tints later, set a new screen and ink pair. Nothing else changes.

### 3.2 Token map

All values are `color-mix(in srgb, var(--lcd-ink) N%, var(--lcd-screen))`, written below as "ink N%".

| Token | Analog value | Day | Night |
|---|---|---|---|
| `--base`, `--canvas`, `--surface`, `--surface-raised`, `--surface-glass` | screen | `#D3DCE1` | `#0B1B2C` |
| `--surface-mid` (hover, active rows) | ink 8% | `#C3CDD3` | `#1B2A3A` |
| `--border-subtle` (decorative lines) | ink 20% | `#ABB5BD` | `#334250` |
| `--border` (control edges) | ink 52% | `#6B7883` | `#737F8A` |
| `--text-primary` | ink | `#0B1B2C` | `#D3DCE1` |
| `--text-secondary` | ink 88% | `#233242` | `#BBC5CB` |
| `--text-muted` | ink 76% | `#3B4957` | `#A3AEB6` |
| `--text-faint` | ink 70% | `#475562` | `#97A2AB` |
| `--accent`, `--focus-ring-color` | ink | `#0B1B2C` | `#D3DCE1` |
| `--accent-hover` | ink 88% | `#233242` | `#BBC5CB` |
| `--accent-dim` | ink 12% | `#BBC5CB` | `#233242` |
| `--on-accent` (new, text on accent) | screen | `#D3DCE1` | `#0B1B2C` |
| `--success`, `--warning`, `--error`, `--info` | ink | `#0B1B2C` | `#D3DCE1` |
| `--card-gradient-start/mid/end` | screen (no gradient) | `#D3DCE1` | `#0B1B2C` |
| `--elevation-1` | `none` | | |
| `--elevation-2/3/4` | `0 0 0 2px` ink (hard outline, no shadow) | | |
| `--lcd-ghost` (unlit segments) | ink 9% | | |

The mixes are declared twice, on `[data-analog]` and on `.lcd-hob`, because a custom property is resolved where it is declared. Anything placed on the hob then follows the hob's own pair with no extra styling.

### 3.3 Fields

A field's fill is only 1.2:1 against the screen, so it is not an edge. Every input, select and textarea is drawn with a 2px `--border` line.

### 3.4 Contrast (WCAG 2.1, measured)

| Text | Day on screen | Day on hover row | Night on screen | Night on hover row |
|---|---|---|---|---|
| primary | 12.50 | 10.76 | 12.50 | 10.49 |
| secondary | 9.40 | 8.09 | 9.91 | 8.31 |
| muted | 6.63 | 5.71 | 7.69 | 6.45 |
| faint | 5.50 | 4.74 | 6.69 | 5.61 |
| inverse (screen on ink) | 12.5 | — | 12.5 | — |
| `--border` (non-text, needs 3.0) | 3.25 | — | 4.25 | — |

Ratios above use browser-sampled 8-bit sRGB values. All four text tokens pass AA (4.5) on both the screen and the hover fill. `--border-subtle` (1.5) is decorative only. It must never be the only edge of an input or button: use `--border` for those.

---

## 4. Shape

- **Corners are notched** with `corner-shape: notch`, set once for everything inside `[data-analog]`. Borders, backgrounds and focus rings follow it. Browsers without it round the same corners by 2–4px.
- **Radius** is the notch size: 2px for controls, 4px for panels, through the `--radius-*` variables that `tailwind.config.ts` reads.
- **Lines are 2px.** Panels use `--border-subtle`, controls `--border`, the shell ink.
- **No panel inside a panel.** The sidebar and the page share one screen with one line between them.
- **A dimmed page is dithered.** Overlays switch off every other pixel. No blur, no transparency.

---

## 5. Type

| Role | Face | Size |
|---|---|---|
| Page titles, headline figures, digits | Geist Pixel Square | Multiples of `--dot` (26.3158px): 1, 1.3333 on phones, 2, 3, 5 |
| Interface text | Urbanist | As in the normal theme, 12px at the smallest |
| Figures in tables, durations, money | Geist Mono, tabular | As in the normal theme |

- One font pixel is one screen pixel at `--dot`. Any other size blurs it.
- Nothing you read at length is set in the pixel face, and never below 26px.
- Its digits are proportional, so clocks use `Digits`: fixed cells with the unlit 8 behind each one.
- The font file lives in `public/pet/fonts/`, because the pet, the app and the marketing site all use it.

---

## 6. Components

| Component | Normal | Analog |
|---|---|---|
| Primary button | accent fill, white text | ink fill, `--on-accent` text |
| Secondary / ghost button | surface + border | screen + 1px `--border`; hover `--surface-mid` |
| Selected nav item, tab, dropdown item | accent tint or fill | Inverse video: ink block, screen text |
| Checkbox (checked) | accent fill | ink fill, screen tick |
| Focus ring | accent 2px | ink 2px, 2px offset |
| Status badge | status hue | ink outline + label; error badges are inverse |
| Toast | tone color | all ink; tone shown by its icon and title |
| Destructive button | red | outlined ink + explicit label ("Delete project") |
| Running timer | ring in a panel | [`AnalogTimer`](../../src/components/lcd/AnalogTimer.tsx): kettle on the hob, a 60-block ruler, digits, when it ends |
| Timer overtime | red digits | full boil, full ruler, inverse "Over" label |
| Dashboard | four stats, quick actions | [`AnalogHome`](../../src/components/lcd/AnalogHome.tsx): kettle, day strip, tasks, week, invoice slip |
| Logged session | check mark card | [`SessionReceipt`](../../src/components/lcd/SessionReceipt.tsx), printed once |
| Row of figures (`lcd-cluster`) | equal cards | one frame; the first figure is wider and on the hob |
| Empty screen | icon | a still life from `public/images/analog/` |
| Project mark ([`ProjectMark.tsx:57-82`](../../src/components/ProjectMark.tsx)) | hue icon on a hue tint | ink icon on `--surface-mid`; identity = icon + name |
| Project tag ([`ProjectTag.tsx:18`](../../src/components/ProjectTag.tsx)) | hue text on a hue tint | ink text, 1px `--border-subtle` |
| Calendar event | project hue block | ink outline block; selected = inverse |
| Images (project logos, avatars) | full color | `filter: grayscale(1)` in v1 |
| Brand mark ([`BrandMark.tsx:56-60`](../../src/components/BrandMark.tsx)) | 3-color SVG chosen per theme | one-ink SVG with `currentColor` ([`ASSET-PROMPTS.md`](ASSET-PROMPTS.md) §1) |
| Kettle loader | floating logo | the baked kettle, boiling (`lcd-boil`) |

**`--on-accent`.** Accent-filled controls use the screen color for their Analog labels. The normal button and select retain their original white foreground. Older controls with a theme-dependent foreground use `--accent-label` in Analog.

**Project colors.** [`constants.ts:37`](../../src/lib/constants.ts) resolves stored IDs, legacy hex colors and per-view fallbacks. [`ProjectMark.tsx:57`](../../src/components/ProjectMark.tsx), [`ProjectTag.tsx:18`](../../src/components/ProjectTag.tsx), [`calendar/page.tsx:198`](../../src/app/calendar/page.tsx) and [`TaskDetailSidebar.tsx:162`](../../src/components/TaskDetailSidebar.tsx) use this shared resolver. The Analog result is `var(--lcd-ink)`. The shared `projectTint` helper uses `color-mix` and accepts CSS variables. Stored color IDs and report export data retain their original values.

**Known exception.** The project **color picker** ([`ProjectIconPicker.tsx:83`](../../src/components/ProjectIconPicker.tsx)) keeps real hues, because the user is choosing data for normal mode. Label it `Shown when Analog is off`.

---

## 7. Charts

Recharts lives in [`src/components/report/charts/`](../../src/components/report/charts/). With one color, series are told apart by **fill pattern**, and the legend and tooltip always name every series.

| Chart | Today | Analog |
|---|---|---|
| Hour of day, weekday ([`HourOfDayChart.tsx`](../../src/components/report/charts/HourOfDayChart.tsx), [`WeekdayChart.tsx`](../../src/components/report/charts/WeekdayChart.tsx)) | `var(--accent)` | ink cut into rows (`SEGMENTS`), so a bar reads as lit segments |
| Billable vs non-billable ([`TimeSeriesChart.tsx:49-55`](../../src/components/report/charts/TimeSeriesChart.tsx)) | success vs faint | ink segments vs diagonal hatch |
| Distribution donut ([`DistributionDonut.tsx:67`](../../src/components/report/charts/DistributionDonut.tsx), max 6 slices + Others) | project / palette hues | pattern ladder below; Others = ink 20% |

**Pattern ladder** (slice order = size order):

| # | Fill |
|---|---|
| 1 | solid ink |
| 2 | diagonal hatch |
| 3 | dots |
| 4 | ink 45% solid |
| 5 | crosshatch |
| 6 | outline only |

- Patterns are SVG `<pattern>` tiles, 6×6, 1px ink strokes, defined once in [`chart-theme.tsx`](../../src/components/report/charts/chart-theme.tsx) and referenced as `fill="url(#lcd-…)"`.
- Legend and tooltip swatches ([`chart-theme.tsx:78-81`](../../src/components/report/charts/chart-theme.tsx)) show the same pattern, not a dot of color.
- Bar radius becomes 0. Gridlines and ticks already use tokens ([`chart-theme.tsx:5-6`](../../src/components/report/charts/chart-theme.tsx)).

---

## 8. Motion

- Motion tokens and durations stay. Some flows wait for animations to finish.
- Nothing lifts, floats, glows or fades on hover.
- **The kettle** ([`KettleDisplay`](../../src/components/lcd/KettleDisplay.tsx)) draws 12 frames a second in the app and 24 on the marketing site. It stops when it is off screen, when the window is hidden, and when it is cold. Without a graphics card it shows a still.
- **The cat** moves only while you point at it.
- `prefers-reduced-motion`, or Settings → Display → Hold the kettle still, draws one frame.

---

## 8a. The home screen

- **Tasks come first.** The stage and the hob together stay under 450px, so today's tasks are on screen without scrolling at 900px.
- **The day strip** ([`DayStrip`](../../src/components/lcd/DayStrip.tsx)) runs 7am to 9pm and stretches to fit earlier or later work. Solid is billable, checked is non-billable, a low bar is a draft. A legend appears once there is more than billable time. Hover a cell for its task.
- **The longest gap** of 45 minutes or more between two pieces of work is named under the strip, and **Add time** opens the entry form with those times filled in.
- It has no Quick Actions panel: the header row and the sidebar already hold every one of them.

## 8b. Artwork

`node scripts/analog/bake.mjs` renders everything in `public/images/analog/` except `offline.svg`. The still lifes are in `scripts/analog/stills.mjs` and share the live kettle's shapes, light and dither. Each file is one bit deep, one pixel per dot, with Day and Night drawn apart.

---

The desktop pet follows the device display setting and defaults to a tuxedo pixel cat in Analog. Its transparent window, mascot previews and timer celebrations share the same ink and screen tokens. See [the pet design system](../pet-design-system.md).

## 9. Out of scope for v1

| Area | Why |
|---|---|
| Marketing and legal pages | They use this palette all the time, through their own stylesheet ([`landing.css`](../../src/components/marketing/landing.css)) and their own Day/Night switch. The Analog setting does not affect them |
| PDF / Excel exports | Clients read them; they stay in full color |
| Tailwind `dark:` variants | They follow the OS, because there's no `darkMode` setting in `tailwind.config.ts`. Only [`constants.ts`](../../src/lib/constants.ts) uses them, and Analog doesn't rely on them. |

---

## 10. Checking a change

**Verification target.** With Analog enabled, all app routes draw from the screen-to-ink range. Section 6 covers the color picker and grayscale user images. The settings preview shows the selected Day or Night palette even when Analog is off. Section 9 lists the excluded surfaces.

**Raw color exceptions.** The two error boundaries keep standalone fallback values in case the root stylesheet fails. `error.tsx` resolves the theme tokens first. The root-replacing `global-error.tsx` uses its emergency palette. The auth page keeps the four Google brand colors for the normal sign-in mark and uses ink in Analog. Settings retains literal swatches for the Day and Night preview. The project picker retains the palette data from `constants.ts`. Report aggregation and export palettes carry original colors to exported documents.

---

## 11. Origin

Inspired by single-color LCD devices in general: kitchen timers, oven clocks, scales. An earlier version of this folder held a teardown of a third-party launcher. None of its palettes, theme names, fonts, icons or copy are used here. Consider renaming the folder from `NOKIA` to `analog`, so the docs don't carry another company's trademark.
