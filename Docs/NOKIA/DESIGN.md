# Kettles Analog mode — design spec

> **Status:** built (2026-12-03).
> **What it is:** an opt-in display mode. The whole app draws in one ink color on one screen color, like a single-color LCD.
> **Read first:** [`Docs/design.md`](../design.md). This doc only lists what Analog changes. Everything not mentioned here keeps the normal rules.
> **Shared Day/Night endpoints:** [LCD palette](../../public/pet/globals.css), imported by the application and the desktop pet.
> **Token source:** [`src/app/globals.css`](../../src/app/globals.css). No hex values in components, same as always.

---

## 1. The idea

One ink on one screen, like the display on an oven timer or a kitchen scale. Everything you see is the ink color at some strength, on the screen color. It feels calm because there is only one color, not because things are faded.

**Rules**

1. **One hue.** Nothing uses a second hue: not projects, not status, not charts.
2. **Two values.** The mode is defined by `screen` and `ink`. Every other color is ink mixed into screen.
3. **Night is a swap.** In dark mode, ink becomes the screen and the screen becomes the ink.
4. **Selection is inverse video.** Selected or primary things are an ink block with screen-colored text.
5. **Flat.** No gradients, no shadows, no glass blur, no see-through layers.
6. **Square.** Corners are 0. Dots and pills become 2px-rounded "pixels".
7. **Numbers look like a display.** Geist Mono with tabular figures.
8. **Never color alone.** Meaning comes from labels, icons, patterns and inversion, since there is only one color.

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
| Apply | [`AppShell.tsx:66-69`](../../src/components/AppShell.tsx) | Read the flag next to the theme, set or remove `dataset.analog`. |
| Control | Settings → Display ([`settings/page.tsx`](../../src/app/settings/page.tsx)) | The first row is the Analog switch. Appearance is a Light/Dark control under it, and a sample timer sits below those two choices. |

**Settings copy**
- Label: `Analog display`
- Help: `One color, like a timer screen. Works with light and dark.`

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
| `--base`, `--canvas`, `--surface-raised`, `--surface-glass` | screen | `#D3DCE1` | `#0B1B2C` |
| `--surface` | ink 4% | `#CBD4DA` | `#132333` |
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
| `--elevation-2/3/4` | `0 0 0 1px var(--border)` (hard outline, no shadow) | | |
| `--lcd-ghost` (new, unlit segments) | ink 7% | `#C5CED4` | `#192939` |

The `*-subtle` and `*-border` status tokens are already `color-mix`es of `--success` and the others in `:root`. They recompute on their own once the base status colors become ink.

### 3.3 CSS

The implementation sits **after** the `[data-theme="dark"]` block in `globals.css`. Both blocks have the same specificity, so order decides. Night uses the two-attribute selector so it wins over Day.

```css
[data-analog] {
  --lcd-screen: #D3DCE1;
  --lcd-ink: #0B1B2C;
}
[data-theme="dark"][data-analog] {
  --lcd-screen: #0B1B2C;
  --lcd-ink: #D3DCE1;
}

[data-analog] {
  --base: var(--lcd-screen);
  --canvas: var(--lcd-screen);
  --surface: color-mix(in srgb, var(--lcd-ink) 4%, var(--lcd-screen));
  --surface-raised: var(--lcd-screen);
  --surface-mid: color-mix(in srgb, var(--lcd-ink) 8%, var(--lcd-screen));
  --surface-glass: var(--lcd-screen);

  --border: color-mix(in srgb, var(--lcd-ink) 52%, var(--lcd-screen));
  --border-subtle: color-mix(in srgb, var(--lcd-ink) 20%, var(--lcd-screen));

  --text-primary: var(--lcd-ink);
  --text-secondary: color-mix(in srgb, var(--lcd-ink) 88%, var(--lcd-screen));
  --text-muted: color-mix(in srgb, var(--lcd-ink) 76%, var(--lcd-screen));
  --text-faint: color-mix(in srgb, var(--lcd-ink) 70%, var(--lcd-screen));

  --accent: var(--lcd-ink);
  --accent-hover: color-mix(in srgb, var(--lcd-ink) 88%, var(--lcd-screen));
  --accent-dim: color-mix(in srgb, var(--lcd-ink) 12%, var(--lcd-screen));
  --on-accent: var(--lcd-screen);
  --focus-ring-color: var(--lcd-ink);

  --card-gradient-start: var(--lcd-screen);
  --card-gradient-mid: var(--lcd-screen);
  --card-gradient-end: var(--lcd-screen);

  --success: var(--lcd-ink);
  --warning: var(--lcd-ink);
  --error: var(--lcd-ink);
  --info: var(--lcd-ink);

  --elevation-1: none;
  --elevation-2: 0 0 0 1px var(--border);
  --elevation-3: 0 0 0 1px var(--border);
  --elevation-4: 0 0 0 1px var(--border);

  --radius-xs: 0px;
  --radius-sm: 0px;
  --radius-control: 0px;
  --radius-md: 0px;
  --radius-lg: 0px;
  --radius-xl: 0px;
  --radius-full: 2px;

  --lcd-ghost: color-mix(in srgb, var(--lcd-ink) 7%, var(--lcd-screen));
}
```

`--on-accent` and the `--radius-*` tokens also have defaults in `:root` that preserve the normal themes.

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

**Radius.** [`tailwind.config.ts:66-76`](../../tailwind.config.ts) reads the radius scale from CSS variables. The normal themes use the existing sizes.

```ts
borderRadius: {
  xs: "var(--radius-xs)",          // :root 4px
  sm: "var(--radius-sm)",          // :root 6px
  control: "var(--radius-control)",// :root 8px
  md: "var(--radius-md)",          // :root 12px
  lg: "var(--radius-lg)",          // :root 16px
  xl: "var(--radius-xl)",          // :root 20px
  full: "var(--radius-full)",      // :root 9999px
},
```

Normal mode looks exactly the same. Analog sets them to 0, with `full` at 2px, so status dots and pills read as square pixels. Arbitrary radii (`rounded-[…]`), Tailwind defaults outside this list (`rounded`, `rounded-2xl`, `rounded-3xl`) and Recharts bar radii skip the variables. Grep for them and move them to the named scale.

**Outlines, not fills.** Normal mode separates layers by tonal shift ([`design.md` §5](../design.md)). Analog has almost no tonal range, so boxes are **drawn with lines**: cards, panels, kanban columns and inputs get a 1px `--border-subtle` outline (controls use `--border`). Many already have `border border-border-subtle`. Add it where a card relies on the background alone.

**Shadows.** The elevation tokens become a hard 1px outline (section 3.2). Some components use Tailwind `shadow-sm` through `shadow-2xl` directly (about 16 uses in 10 files) and skip the tokens. Move them to `shadow-elevation-*`.

---

## 5. Type

- **UI text stays Urbanist.** Monospace everywhere would run wider and crowd the kanban cards, tables and the 204px sidebar.
- **Numbers use Geist Mono + `tabular-nums`:** the timer, durations, totals, money, and dates in tables. The timer already does this ([`timer/page.tsx:837-857`](../../src/app/timer/page.tsx)).
- **No new font in v1.** Optional later: a 7-segment display face for the timer hero only. It must be OFL-licensed, self-hosted, and meet the same contrast.
- **Ghost segments.** On the timer hero only, draw `88:88:88` in `--lcd-ghost` behind the live digits, `aria-hidden`, same font and size. It looks like the unlit segments of a real display. Don't use it on small numbers, where it just reads as noise.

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
| Timer overtime ([`timer/page.tsx:844`](../../src/app/timer/page.tsx), now `var(--error)`) | red digits | inverse block behind the digits + an "Over" label |
| Project mark ([`ProjectMark.tsx:57-82`](../../src/components/ProjectMark.tsx)) | hue icon on a hue tint | ink icon on `--surface-mid`; identity = icon + name |
| Project tag ([`ProjectTag.tsx:18`](../../src/components/ProjectTag.tsx)) | hue text on a hue tint | ink text, 1px `--border-subtle` |
| Calendar event | project hue block | ink outline block; selected = inverse |
| Images (project logos, avatars) | full color | `filter: grayscale(1)` in v1 |
| Brand mark ([`BrandMark.tsx:56-60`](../../src/components/BrandMark.tsx)) | 3-color SVG chosen per theme | one-ink SVG with `currentColor` ([`ASSET-PROMPTS.md`](ASSET-PROMPTS.md) §1) |
| Kettle loader / animations | some raw hex | ink and ink mixes only; Analog loader in [`ASSET-PROMPTS.md`](ASSET-PROMPTS.md) §4 |

**`--on-accent`.** Accent-filled controls use the screen color for their Analog labels. The normal button and select retain their original white foreground. Older controls with a theme-dependent foreground use `--accent-label` in Analog.

**Project colors.** [`constants.ts:37`](../../src/lib/constants.ts) resolves stored IDs, legacy hex colors and per-view fallbacks. [`ProjectMark.tsx:57`](../../src/components/ProjectMark.tsx), [`ProjectTag.tsx:18`](../../src/components/ProjectTag.tsx), [`calendar/page.tsx:198`](../../src/app/calendar/page.tsx) and [`TaskDetailSidebar.tsx:162`](../../src/components/TaskDetailSidebar.tsx) use this shared resolver. The Analog result is `var(--lcd-ink)`. The shared `projectTint` helper uses `color-mix` and accepts CSS variables. Stored color IDs and report export data retain their original values.

**Known exception.** The project **color picker** ([`ProjectIconPicker.tsx:83`](../../src/components/ProjectIconPicker.tsx)) keeps real hues, because the user is choosing data for normal mode. Label it `Shown when Analog is off`.

---

## 7. Charts

Recharts lives in [`src/components/report/charts/`](../../src/components/report/charts/). With one color, series are told apart by **fill pattern**, and the legend and tooltip always name every series.

| Chart | Today | Analog |
|---|---|---|
| Hour of day, weekday ([`HourOfDayChart.tsx:45`](../../src/components/report/charts/HourOfDayChart.tsx), [`WeekdayChart.tsx:53`](../../src/components/report/charts/WeekdayChart.tsx)) | `var(--accent)` | ink, through the tokens with no code change |
| Billable vs non-billable ([`TimeSeriesChart.tsx:49-55`](../../src/components/report/charts/TimeSeriesChart.tsx)) | success vs faint | solid ink vs diagonal hatch |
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
- Remove the hover lift (`translateY(-1px)`): display elements don't move.
- Color changes stay instant or near-instant (`--motion-fast`). No fading glows.
- `prefers-reduced-motion` behaves as it does today.

---

The desktop pet follows the device display setting and defaults to a tuxedo pixel cat in Analog. Its transparent window, mascot previews and timer celebrations share the same ink and screen tokens. See [the pet design system](../pet-design-system.md).

## 9. Out of scope for v1

| Area | Why |
|---|---|
| Marketing and legal pages | They use this palette all the time, through their own stylesheet ([`landing.css`](../../src/components/marketing/landing.css)) and their own Day/Night switch. The Analog setting does not affect them |
| PDF / Excel exports | Clients read them; they stay in full color |
| Theme flash on first paint | Already present: the theme is applied in an effect ([`AppShell.tsx:143-146`](../../src/components/AppShell.tsx)). Analog inherits it. Fix both later with a small inline script in `<head>`. |
| Tailwind `dark:` variants | They follow the OS, because there's no `darkMode` setting in `tailwind.config.ts`. Only [`constants.ts`](../../src/lib/constants.ts) uses them, and Analog doesn't rely on them. |

---

## 10. Build order

1. Palette and radius tokens.
2. Device-local switch and theme preview.
3. Project color resolution and tint mixing.
4. Controls, surfaces, selected states and normal-mode color fallbacks.
5. Chart patterns, legends, tooltips and square bars.
6. Timer ghost digits and inverse overtime.
7. Brand masks, four-frame loader and six empty-state spots.
8. Project guides and browser verification.

**Verification target.** With Analog enabled, all app routes draw from the screen-to-ink range. Section 6 covers the color picker and grayscale user images. The settings preview shows the selected Day or Night palette even when Analog is off. Section 9 lists the excluded surfaces.

**Raw color exceptions.** The two error boundaries keep standalone fallback values in case the root stylesheet fails. `error.tsx` resolves the theme tokens first. The root-replacing `global-error.tsx` uses its emergency palette. The auth page keeps the four Google brand colors for the normal sign-in mark and uses ink in Analog. Settings retains literal swatches for the Day and Night preview. The project picker retains the palette data from `constants.ts`. Report aggregation and export palettes carry original colors to exported documents.

---

## 11. Origin

Inspired by single-color LCD devices in general: kitchen timers, oven clocks, scales. An earlier version of this folder held a teardown of a third-party launcher. None of its palettes, theme names, fonts, icons or copy are used here. Consider renaming the folder from `NOKIA` to `analog`, so the docs don't carry another company's trademark.
