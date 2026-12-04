# Kettles Analog mode — asset prompts

> Prompts for making Analog-mode assets with an image model (GPT Image, Midjourney, Firefly) or a vector model (Recraft).
> The spec for the mode is [`DESIGN.md`](DESIGN.md): one ink on one screen, like a single-color LCD.
> **Generated images are references, not ship assets.** Every shipped asset is redrawn as SVG or code that takes its color from `--lcd-ink`, so the same file works in Day and Night.

---

## 0. How to use

1. Put the **style anchor** (0.1) or the **pixel anchor** (0.2) in front of every prompt. Add the **avoid list** (0.3) as the negative prompt or the last line.
2. Generate 4–8 options, pick one, then redraw it by hand: as a one-color SVG (`fill="currentColor"`), or as a pixel grid exported to SVG rects.
3. The hex values below are the **Day** panel. Night is the same art with the colors swapped by CSS. Never generate separate Night art.

### 0.1 Style anchor (illustration, marks)

```
Single-color LCD display style. Exactly two flat colors: screen #D3DCE1 and ink #0B1B2C. The ink may appear at lower strength only as a flat solid tint of the same blue-black, never as a second hue. Crisp hard edges, square corners, even line weight. No glow, no gradients, no shadows, no reflections, no texture noise. Calm, precise, lots of empty screen.
```

### 0.2 Pixel anchor (sprites, loader, spots)

```
Strict 1-bit pixel art on a square pixel grid. One color only: ink #0B1B2C on a transparent background. No anti-aliasing, no dithering, no second tone. Clear silhouette that reads at 1x size.
```

### 0.3 Avoid list (every prompt)

```
no text, no letters, no logos, no watermarks, no emojis, no second hue, no gradients, no glow, no drop shadows, no 3D render, no photorealism, no glossy screen, no device bezel or phone body, no real phone brands, no classic phone games, no sunrise-on-horizon mark, no isometric stacked cubes, no rolling hills with a tree, no green phosphor terminal, no blue crash screen
```

---

## 1. Brand mark, one ink

**Why:** the current logo files use three colors: two blues (`#3385ff`, `#85c2ff`) plus a dark or white wordmark. They are [`kettlesicon.svg`](../../public/images/kettlesicon.svg), [`kettleslong.svg`](../../public/images/kettleslong.svg) and [`kettleslongLight.svg`](../../public/images/kettleslongLight.svg). In Analog, the logo has to be one ink.

**Don't generate this one. Redraw it in a vector editor:**
- Merge the two blues into one ink shape. Where the two blues separate parts of the mark, separate them with a 1–2px **knockout gap**, not a lighter tone.
- Wordmark in the same ink.
- Save as `public/images/kettlesicon-ink.svg` and `public/images/kettleslong-ink.svg`, with `fill="currentColor"` and no other fills.
- Render it inline, or as a CSS mask filled with `var(--lcd-ink)`, so Day and Night come from one file. [`BrandMark.tsx:56-60`](../../src/components/BrandMark.tsx) picks the file today.
- Check: the icon still reads at 16px.

**Optional exploration prompt** (attach the current icon as an image reference):
```
[style anchor] Redraw the attached kettle mark as a single-color stencil: one ink shape on the screen color, parts separated by thin gaps instead of a second color. Same proportions, same silhouette, centered, generous padding. Vector, crisp edges. [avoid list]
```

---

## 2. Timer digits

**Ghost segments need no asset.** They are the text `88:88:88` drawn in `--lcd-ghost` behind the live digits (DESIGN.md §5).

**A 7-segment face is optional and for the timer hero only.** Don't generate a font: pick an existing OFL-licensed 7-segment face, self-host it, and check contrast. Use the prompt below only to explore proportions before choosing one, or to draw a custom digit set as SVG.

```
[style anchor] Reference sheet of seven-segment display digits 0 to 9 and a colon, ink #0B1B2C on screen #D3DCE1. Unlit segments shown faintly as a flat tint of the ink at about 7 percent. Slanted 6 degrees, segments with clipped ends, even stroke weight, generous gaps between segments. Flat, no glow. [avoid list, but allow digits]
```

---

## 3. Pet, 1-bit atlas

Analog uses an ink mask registered to the selected mascot. The Analog cat and both existing stock overlays retain their v2 look rows. Uploaded mascots and the original kettle celebration use the **v1 sprite contract** ([`Docs/pet-mascot-kit.md`](../pet-mascot-kit.md)):

| Property | Value |
|---|---|
| Cell | `192 x 208` px |
| Sheet | `8 x 9` cells → `1536 x 1872` px |
| Rows | [`Docs/pet-kit/animation-rows.json`](../pet-kit/animation-rows.json) |
| Background | transparent |

Read [`Docs/pet-design-system.md`](../pet-design-system.md) before starting. Convert one row at a time, using the existing frames as image references, and keep each frame lined up exactly so the animation doesn't jitter.

```
[pixel anchor] Convert the attached mascot frame to 1-bit pixel art. Keep the same pose, silhouette, position and padding inside a 192x208 cell. Draw inner detail with 1 to 2 pixel ink lines and knocked-out gaps, never with a second tone. Transparent background. [avoid list]
```

Validate before swapping:
```
node scripts/pet/validate-pet-atlas.mjs --atlas public/pet/assets/<name>.png --config public/pet/pet.config.json
```
The separate pet window subscribes to the shared device display preference and rereads it on startup. The same mask serves Day and Night.

---

## 4. Kettle loader

The Analog version of `<KettleLoader>` is a small LCD-style loop: the kettle stays still while steam segments light up one by one.

**Spec:** 24×24 grid, 4 frames, shipped as one SVG whose steam segments are switched by CSS `steps()`, so it recolors with `--lcd-ink`. Unlit segments use `--lcd-ghost`. With `prefers-reduced-motion`, show the last frame, not moving.

```
[pixel anchor] Four-frame sprite strip, 24x24 pixels per frame. A small kettle, identical in every frame. Above the spout, steam drawn as three short segments; frame 1 has none lit, frame 2 one, frame 3 two, frame 4 all three. Unlit segments drawn as a faint flat tint of the ink. [avoid list]
```

---

## 5. Empty states and error pages

Small 1-bit spots for places that use [`empty-state.tsx`](../../src/components/ui/empty-state.tsx) and the not-found page.

**Spec:** 48×48 pixel grid, ink only. Display at integer scale only (2× or 3×) with `image-rendering: pixelated`. Ship as SVG rects or a single path with `fill="currentColor"`.

| Where | Prompt core |
|---|---|
| No tasks | `a single kettle resting on a stove ring, no steam, calm` |
| No sessions yet | `a round kitchen timer dial set to zero` |
| No projects | `one empty shelf with a single cup on it` |
| Report has no data | `an empty measuring jug with tick marks on its side` |
| Not found | `the dashed outline of a kettle where a kettle used to stand` |
| Offline, sync paused | `a kettle with its cord unplugged, plug lying beside it` |

```
[pixel anchor] Small spot illustration on a 48x48 pixel grid. {PROMPT CORE}. Centered, 4 pixel margin, ink only. [avoid list]
```

---

## 6. Chart patterns (draw in code, don't generate)

DESIGN.md §7 describes the pattern ladder. These are the tiles, to be defined once in [`chart-theme.tsx`](../../src/components/report/charts/chart-theme.tsx). Recharts already accepts `var()` fills in this codebase.

```svg
<defs>
  <pattern id="lcd-hatch" width="6" height="6" patternUnits="userSpaceOnUse">
    <path d="M-1 1L1 -1M0 6L6 0M5 7L7 5" stroke="var(--lcd-ink)" stroke-width="1" />
  </pattern>
  <pattern id="lcd-dots" width="6" height="6" patternUnits="userSpaceOnUse">
    <rect x="2" y="2" width="2" height="2" fill="var(--lcd-ink)" />
  </pattern>
  <pattern id="lcd-cross" width="6" height="6" patternUnits="userSpaceOnUse">
    <path d="M0 6L6 0M0 0L6 6" stroke="var(--lcd-ink)" stroke-width="1" />
  </pattern>
</defs>
```

Solid ink, ink 45% and outline-only need no pattern: they are plain `fill` and `stroke` values.

---

## 7. Store and landing images

Don't generate screenshots. Turn Analog on, take real screenshots of the timer and dashboard in Day and Night, and place them on a flat `#D3DCE1` background with one short caption each, written by hand.

---

## 8. Checklist before shipping any asset

- [ ] Redrawn as SVG or code, not a raw AI image
- [ ] One ink only: `currentColor` or `var(--lcd-ink)`. The same file works in Day and Night
- [ ] Pixel art shown at integer scale with `image-rendering: pixelated`
- [ ] No text baked in
- [ ] Reads at its smallest size: 16px for marks, 48px for spots, 24px for the loader
- [ ] Doesn't resemble third-party marks: other launchers' icons, phone brands, classic phone games
- [ ] Pet atlas passes `npm run validate:pet`
- [ ] The image tool's terms allow commercial use
