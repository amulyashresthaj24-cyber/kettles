# Character RPG & Rewards (Game Mode) — Design & Implementation Spec

> **Status:** Planning spec (locked product decisions, ready for phased implementation).
> **Written:** 2026-12-19
> **Conventions:** [`AGENTS.md`](../AGENTS.md) · Product contract: [`system.md`](system.md) · Design system: [`design.md`](design.md) · Pet rules: [`pet-design-system.md`](pet-design-system.md)

---

## 0. How to use this document

1. Read **§1 (Side Mode concept)** and **§2 (Verified codebase facts)** before designing or writing code.
2. **§3 (Locked decisions)** records every product and architectural choice agreed upfront. Do not silently invert them.
3. **§4–§6** define the exact math, paper-doll rendering contract, database schema, and API surface.
4. **§9** breaks delivery into five vertical milestones (`M0`–`M4`), each shippable and testable on its own.

**Core invariant:** Kettles is a trustworthy time-tracking and billing ledger first (`Docs/system.md`). Game Mode is a **side mode** layered on top of real work — it never alters billed durations, never blocks a timer action, and never introduces guilt or clutter for users who keep it off.

---

## 1. Product Concept — Game Mode as a Side Mode

Game Mode is an optional, Habitica-inspired RPG progression and character customization layer that turns completed tasks and focused work sessions into character growth, Gold, wardrobe gear, collectibles, and user-defined real-life rewards.

### Why a Side Mode

Kettles already proves that optional personality layers work best as clean modes (for example, `Analog` display mode via `src/lib/use-analog.ts` and desktop `Pet mode` in `Sidebar.tsx`):

- **When Game Mode is OFF (default for clean ledger users, or toggled off anytime):**
  - Zero RPG UI appears in `Sidebar.tsx`, `MobileNav.tsx`, `Dashboard.tsx`, `tasks/page.tsx`, or `timer/page.tsx`.
  - No reward toasts fire and the desktop pet stays strictly on its ledger-intervention rules (`Docs/pet-design-system.md`).
  - Character progress is preserved in the database — turning Game Mode off hides the layer without deleting anything.
- **When Game Mode is ON:**
  - A **Character** route (`/character`) appears in `Sidebar.tsx` and `MobileNav.tsx`.
  - A compact **Character HUD Card** (layered mini-avatar, Level, XP bar, Gold balance, Streak) appears in the sidebar above the bottom controls.
  - Completing tasks and confirming timer sessions award XP, Gold, attribute progress, and occasional loot drops with a subtle, non-blocking reward toast (matching `Docs/design.md` motion rules: crisp, under 240ms, no full-screen confetti).
  - Unlockable **Desktop Pet Skins** earned in Game Mode become selectable in Settings → Mascot & Pet and in the Character Wardrobe.

### Toggle surfaces

| Surface | Control |
| --- | --- |
| `Sidebar.tsx` footer (next to Pet mode & Dark/Light toggle) | Compact `Game mode` toggle row with `On` / `Off` pill |
| `MobileNav.tsx` "More" sheet | `Game mode` toggle row |
| `src/app/settings/page.tsx` | Dedicated Game Mode toggle + optional sub-toggles (reward toasts, sidebar mini-card, pet level-up jump) |

---

## 2. Verified Codebase Facts

Every fact below was verified directly against the repository:

| # | Fact | Source |
| --- | --- | --- |
| F1 | `Task` already carries `urgency` (`"urgent" \| "high" \| "normal" \| "low"`), `status` (`"todo" \| "doing" \| "done"`), `estimateMinutes?: number`, and `completedAt?: number`. | `src/lib/types.ts` |
| F2 | Task status transitions go through `setTaskStatus(id, status)` in the entities slice, which sets `completedAt = Date.now()` on `"done"` and clears it otherwise. | `src/lib/store/slices/entities.ts` |
| F3 | Timer sessions lock to confirmed ledger entries in `confirmSession()` (and manual entries in `addManualSession()`). Both live in the sessions slice and expose `durationSeconds`, `taskId`, `projectId`, and `billable`. | `src/lib/store/slices/sessions.ts` |
| F4 | `UserPreferences` syncs across devices as one JSONB blob on `user_profiles.preferences` via `setPreferences()` / `flushPreferences()` with last-write-wins timestamp `preferencesUpdatedAt`. Adding boolean preferences needs no migration. | `src/lib/types.ts`, `src/lib/store/slices/preferences.ts`, `supabase/migrations/20260809000000_user_preferences.sql` |
| F5 | `useApp` assembles slices in `src/lib/store-supabase.ts` and persists a `partialize` subset via `createDeferredStorage`. `clearAll()` in `src/lib/store/slices/loading.ts` must reset every per-account slice on sign-out. | `src/lib/store-supabase.ts`, `src/lib/store/slices/loading.ts` |
| F6 | Desktop pet sprites are flattened raster atlases (`192×208` px cells: stock v2 `8×11` with 16 look angles, user v1 `8×9`). `PetSprite.tsx` and `public/pet/pet.js` consume sprite presets; `pet-config.test.ts` validates all `*_PRESET` configs in `pet.js`. | `Docs/pet-design-system.md`, `public/pet/pet.js`, `src/components/PetSprite.tsx` |
| F7 | Tests run with Vitest in `environment: "node"` on `src/**/*.test.ts` only — no jsdom, no component tests. Pure logic modules in `src/lib/` are the unit-test seam. | `AGENTS.md`, `vitest.config.ts` |
| F8 | Edge functions follow `withCors` + `handleCors` + `getSupabaseClient(req)` + `auth.getUser()` + `user_id` RLS defense-in-depth, using Deno std imports. | `supabase/functions/CLAUDE.md` |
| F9 | UI rules: CSS vars from `src/app/globals.css` (no hardcoded hex, no `#000`), icons from `src/components/ui/icon.tsx` (no emojis in UI), popups on `src/components/ui/modal.tsx`, layouts via `src/components/layout/`, motion tokens `duration-fast\|base\|slow\|slower` (no `transition-all`). | `AGENTS.md`, `Docs/design.md` |

---

## 3. Locked Decisions

### D1 — Game Mode is a toggleable Side Mode (`preferences.gameModeEnabled`)
- Stored in `UserPreferences` (`gameModeEnabled?: boolean`, defaulting to `false`, plus `gameRewardToastsEnabled?: boolean` defaulting to `true` when Game Mode is on).
- Toggling off hides all RPG UI immediately and pauses RPG accrual without erasing character state, inventory, or history.

### D2 — Hybrid Avatar Architecture (Layered Paper-Doll + Unlockable Desktop Pet Skins)
- **In-app character (`CharacterAvatar`)**: A crisp, composable multi-layer SVG paper-doll character rendered on a canonical `160×160` coordinate grid. Supports instant mix-and-match across body/skin, hair, headwear, outfit, eyewear/face, handheld item, cloak/back, background scene, and companion badge — on both web and desktop, in Dark, Light, and Analog themes.
- **Desktop pet connection**: Rather than authoring combinatorial `192×208` animation sprite sheets per clothing piece, Game Mode unlocks curated **Desktop Pet Skins / Companions** (v1/v2 presets conforming to `Docs/pet-design-system.md`). Equipping an unlocked skin syncs with `preferences.activeMascot`.
- **Why rejected:** Full layered `192×208` animated clothing atlases would require 8×9–8×11 frames per garment (massive art bottleneck); keeping the pet completely disconnected would miss the delight of linking the two companion systems.

### D3 — Positive-Only Progression (No HP Loss, No Guilt, No Death Penalty)
- **Included:** Level, XP, Gold (`coins`), Focus Streak (with forgiving rest-day grace), 4 positive Attributes (`Focus`, `Craft`, `Momentum`, `Consistency`), Equipment/Cosmetic Wardrobe, Loot Drops, Collection Compendium, Milestones, and Custom User Rewards.
- **Explicitly excluded:** Health Points (HP) damage, missed-task penalties, level/item loss, or guilt-inducing copy.
- Aligns with `Docs/pet-design-system.md` ("No guilt, no judgment") and keeps freelancers coming back after time off.

### D4 — Reward Sources: Existing Tasks + Confirmed Timer Sessions + Streaks
- **Task completions** (`setTaskStatus(id, "done")`): scaled by `urgency` and `estimateMinutes`.
- **Confirmed focus sessions** (`confirmSession()` and `addManualSession()`): scaled by confirmed duration with a sensible daily cap so backfilled logs remain balanced.
- **Streaks & Milestones**: bonus XP/Gold multipliers and milestone chests for consistent workdays.
- **Out of scope for v1:** Separate Habits & Dailies entity tables. Existing Tasks + Timer Sessions already represent the user's real work; adding Habits/Dailies can be evaluated as a later optional module once the core RPG loop is proven.

### D5 — Anti-Farm Idempotent Reward Ledger
- Every reward grant is keyed by a deterministic `idempotency_key` (for example, `task:<taskId>`, `session:<sessionId>`, `streak:<YYYY-MM-DD>`, `milestone:<milestoneId>`).
- Toggling a task `done → todo → done` **never** awards XP or Gold a second time.
- Deleting or discarding a session never creates negative penalties, and already-banked ledger keys stay sealed.
- Reconciling offline edits or multi-device sync cannot double-grant rewards because the Postgres `UNIQUE (user_id, idempotency_key)` constraint rejects duplicates cleanly.

### D6 — Pure RPG Engine in `src/lib/rpg/`
- All progression math, catalog definitions, drop rolls (seeded deterministically from `idempotencyKey`), and state reducers live in pure TypeScript modules under `src/lib/rpg/` with zero React, DOM, Supabase, or `Date.now()` calls.
- Matches the architecture of `src/lib/pet-context.ts` and `src/lib/session-timeline.ts` so every formula, edge case, and cap is covered by `vitest` in Node.

### D7 — Dedicated Persistence Tables (Not Crammed into `user_profiles.preferences`)
- `user_profiles.preferences` uses whole-object last-write-wins (`preferencesUpdatedAt`), which is great for toggles (`gameModeEnabled`) but unsafe for currency, inventory, and reward history across devices.
- RPG state lives in three small, RLS-protected tables (`character_profiles`, `character_ledger`, `character_custom_rewards`) accessed through one edge function (`supabase/functions/character/index.ts`).

### D8 — Calm Tone & Zero-Noise Visual Integration
- Character UI uses Kettles' existing design tokens (`--base`, `--surface`, `--surface-raised`, `--accent`, `--success`), Urbanist + Geist Mono typography, and `@phosphor-icons/react` icons via `src/components/ui/icon.tsx`.
- No emojis in UI. No garish neon game chrome bleeding into invoices, reports, or the timer receipt.

---

## 4. Character State, Progression & Economy Math

All formulas below live in `src/lib/rpg/progression.ts` and `src/lib/rpg/rewards.ts`.

### 4.1 Character State Model

| Field | Type | Description |
| --- | --- | --- |
| `displayName` | `string` | Character name (defaults to `profile.fullName` or `"Focus Explorer"`) |
| `titleId` | `string` | Equipped unlockable title (e.g. `"Apprentice"`, `"Deep Diver"`, `"Timekeeper"`) |
| `archetype` | `"artisan" \| "architect" \| "alchemist" \| "ranger"` | Flavor role chosen on character setup (grants a starter outfit & subtle +10% attribute affinity, changeable later) |
| `level` | `number` | Derived from `totalXp` (starts at `1`) |
| `totalXp` | `number` | Monotonic cumulative XP earned |
| `gold` | `number` | Current spendable Gold balance (`>= 0`) |
| `lifetimeGold` | `number` | Cumulative Gold earned (drives wealth milestones) |
| `streakDays` | `number` | Active consecutive workday streak |
| `longestStreakDays` | `number` | Best streak ever achieved |
| `lastActiveDate` | `string \| null` | Local `YYYY-MM-DD` of last qualifying reward event |
| `streakGraceTokens` | `number` | Earned 1 per 7-day streak (max 2); automatically preserves streak across an unworked day/weekend without penalty |
| `attributes` | `{ focus, craft, momentum, consistency }` | Derived scores (base from work history + equipped gear bonuses) |
| `appearance` | `CharacterAppearance` | Skin tone, hair style/color, eye style/expression |
| `equipped` | `EquippedLoadout` | Equipped item ID per clothing/scene/companion slot |
| `ownedItemIds` | `string[]` | All unlocked wardrobe, scene, collectible, and pet skin IDs |
| `unlockedMilestoneIds` | `string[]` | Completed achievement IDs |

### 4.2 Level & XP Curve

Smooth quadratic curve designed so early levels feel immediately rewarding (levels 1–5 in the first few days) while long-term mastery stays meaningful:

```ts
// XP required to advance from level L to L + 1
export function xpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(100 + (safeLevel - 1) * 45 + Math.pow(safeLevel - 1, 1.5) * 15);
}
```

| Level | XP to Next | Cumulative XP | Typical Cadence |
| --- | --- | --- | --- |
| 1 → 2 | 100 XP | 100 XP | ~2–3 tasks + 1 focus session |
| 2 → 3 | 160 XP | 260 XP | Day 1–2 |
| 5 → 6 | 400 XP | 1,250 XP | End of Week 1 |
| 10 → 11 | 910 XP | ~4,850 XP | ~Month 1 |
| 20 → 21 | 2,197 XP | ~20,500 XP | Seasoned user |

Leveling up awards a **Level-Up Bonus**: `+25 Gold` (plus `+5 Gold * Math.floor(level / 5)`), and every 5th level unlocks a milestone title/frame.

### 4.3 Task Completion Rewards

Triggered once per unique `task:<taskId>` when `status` transitions to `"done"`:

| Task `urgency` | Base XP | Base Gold | Loot Drop Roll |
| --- | --- | --- | --- |
| `low` | 15 XP | 8 G | 8% |
| `normal` | 25 XP | 14 G | 14% |
| `high` | 40 XP | 22 G | 22% |
| `urgent` | 55 XP | 30 G | 30% |

**Estimate bonus** (when `task.estimateMinutes` is set):
- `estimateBonusMultiplier = 1 + Math.min(0.6, Math.floor(estimateMinutes / 30) * 0.15)` (caps at `+60%` for 2h+ tasks).
- **Daily task anti-farm guard**: Full rewards for the first **15 completed tasks/day**; tasks 16–30 award 50%; beyond 30 award 0 (prevents creating dummy tasks to farm Gold while never capping a real heavy workday).

### 4.4 Confirmed Focus Session Rewards

Triggered once per unique `session:<sessionId>` on `confirmSession()` (and optionally `addManualSession()` at 50% weight so live focus is gently preferred without punishing forgotten timer logs):

- **Minimum threshold:** Sessions shorter than **5 minutes** (`300s`) earn `0` (prevents accidental start/stop farming).
- **Rate:** `12 XP` and `6 Gold` per **15 minutes** of confirmed focus time (`Math.floor(durationSeconds / 900)` blocks), plus an **Estimate Completion Bonus** of `+15 XP / +8 Gold` when the session had an `estimateMinutes >= 15` and reached `>= 80%` of the target.
- **Daily focus cap:** Up to **8 hours (32 blocks)** per local day earn rewards (max `384 XP` / `192 Gold` from timer time alone per day).
- **Loot roll:** Sessions `>= 25 minutes` roll a `18%` chance for a collectible drop (`28%` for `>= 50 minutes`).

### 4.5 Streak Multiplier (Forgiving)

Any local calendar day with at least **1 completed task** OR **15+ minutes of confirmed focus** counts as an active workday:

- **Streak multiplier** applied to XP and Gold:
  - Days 1–2: `1.0×`
  - Days 3–6: `1.1×`
  - Days 7–13: `1.2×`
  - Days 14–29: `1.3×`
  - Days 30+: `1.4×` (hard cap so numbers stay readable)
- **Rest-Day Grace:** Skipping a day automatically consumes 1 `streakGraceToken` (earned every 7 streak days, up to 2 held) instead of resetting the streak. If no token is available, the streak gently restarts at 1 on the next workday — no HP loss, no scary warning.

### 4.6 Four Positive Attributes

Displayed as clean stat bars on the Character Profile (no complex combat formulas needed in v1):

| Attribute | Driven By | Equipped Gear Synergy |
| --- | --- | --- |
| **Focus** | Confirmed timer hours | +Focus items subtly boost session XP (`+1%` per point, capped at `+20%`) |
| **Craft** | Completed tasks (`normal`/`high`/`urgent`) | +Craft items subtly boost task Gold (`+1%` per point, capped at `+20%`) |
| **Momentum** | Active streak + estimate completions | +Momentum items boost rare drop chance (`+0.5%` per point, capped at `+10%`) |
| **Consistency** | Active days in last 30 days | +Consistency items grant bonus milestone progress |

### 4.7 Custom User Rewards (Habitica Signature Loop)

Users create their own real-life rewards in the **Shop → My Rewards** section:
- Fields: `id`, `title` (e.g., *"Specialty iced latte"*), `notes`, `costGold` (e.g., `60`), `icon` (Phosphor icon key), `redeemCount`, `archived`.
- Clicking **Redeem** deducts `costGold`, increments `redeemCount`, appends a `custom_reward_redeem` entry to `character_ledger`, and shows a quiet confirmation.
- Gives Gold tangible real-world value even after a user owns all cosmetics they want.

---

## 5. Layered Paper-Doll Customization & Catalog Architecture

### 5.1 Layered SVG Paper-Doll Renderer (`src/components/character/CharacterAvatar.tsx`)

All character art renders inside a deterministic `160×160` SVG stage composed from ordered layers. Every layer is a pure React SVG component keyed by item ID in `src/components/character/layers/`:

```
z-index  Slot              Required?  Notes
──────────────────────────────────────────────────────────────────────
0        background        Yes        Scene backdrop (Workshop, Night Desk, Observatory, Cafe, Minimal Grid...)
1        aura / frame      No         Subtle level-tier halo or analog border (respects Analog mode)
2        backAccessory     No         Cape, backpack, scarf tails, steam kettle pack
3        bodyBase          Yes        Base silhouette with selectable skin tone palette (6 tones)
4        bottoms           Yes        Trousers, shorts, skirt, overalls
5        topOutfit         Yes        Hoodie, sweater, tunic, studio jacket, wizard robe, apron
6        eyesAndFace       Yes        Expression / eyes + optional freckles/blush
7        hair              Yes        8+ starter styles × 8 selectable hair colors
8        eyewear           No         Round specs, visor, studio frames, monocle
9        headwear          No         Beanie, cap, headphones, wizard hat, crown, kettle-ear hood
10       heldItem          No         Coffee mug, laptop, stylus, lantern, brass kettle, mechanical keyboard
11       companionSlot     No         Mini companion perched beside character (Classic Kettle, Tuxedo Cat, Companion Sprite, Steam Spirit...)
```

**Design constraints:**
- **Theme & Analog aware:** Layer palettes use CSS variables where appropriate for backgrounds/frames and keep strong silhouette contrast in Dark, Light, and Analog LCD modes (in Analog mode, `CharacterAvatar` applies the monochrome/LCD treatment matching `Docs/NOKIA/DESIGN.md`).
- **Multiple sizes from one component:** `size="xs" (32px)` for Sidebar mini-HUD, `size="sm" (48px)` for compact headers, `size="md" (128px)` for Wardrobe cards, `size="lg" (220px)` for the main Character Profile stage.
- **No external runtime image dependencies** for base clothing — instant paint, zero layout shift, crisp at every DPI, offline-ready.

### 5.2 Item Catalog (`src/lib/rpg/catalog.ts`)

Declarative, versioned catalog divided into 4 acquisition channels:

| Category | Starter (Free) | Shop (Gold) | Loot Drops / Milestones |
| --- | --- | --- | --- |
| **Base Appearance** (skin tones, expressions, 8 hair styles, 8 hair colors) | All free | — | — |
| **Clothes** (tops, bottoms, headwear, eyewear, back, held items) | 2–3 starter sets per slot | ~24–30 curated items (`30 G` – `400 G`) | ~8–10 rare/epic set pieces |
| **Background Scenes** | 2 starter scenes (`Studio Dark`, `Morning Desk`) | 6 scenes (`Cozy Cafe`, `Rainy Window`, `Observatory`, `Botanical Loft`, ...) | 2 milestone scenes |
| **Collectible Trinkets & Badges** | — | — | ~16 rare collectibles displayed in the Collection shelf (e.g. *Copper Whistle*, *Midnight Espresso*, *Zero-Drift Compass*) |
| **Desktop Pet Skins** | Stock `kettle` & `female` (always free) | Unlockable themed skins (e.g. *Analog Tuxedo Cat* unlockable for standard mode, plus future v1/v2 seasonal skins) | Milestone skin unlock at Level 10 |

**Item schema (`CatalogItem`):**
```ts
export type ItemSlot =
  | "background"
  | "backAccessory"
  | "bottoms"
  | "topOutfit"
  | "eyewear"
  | "headwear"
  | "heldItem"
  | "companion"
  | "petSkin"
  | "collectible"
  | "title";

export type ItemRarity = "common" | "uncommon" | "rare" | "epic";

export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  slot: ItemSlot;
  rarity: ItemRarity;
  acquisition: "starter" | "shop" | "drop" | "milestone";
  priceGold?: number;
  minLevel?: number;
  setId?: string;
  statBonus?: Partial<Record<"focus" | "craft" | "momentum" | "consistency", number>>;
  /** Maps a petSkin item to a mascot preset key recognized by `public/pet/pet.js`. */
  mascotPresetId?: string;
}
```

### 5.3 Desktop Pet Integration (Hybrid Link)

- Existing stock mascots (`kettle`, `female`, `custom`) remain free and untouched for every user.
- Game Mode adds **companion parity**: selecting a companion in the Character Wardrobe updates the character stage's `companion` slot, and unlocking a `petSkin` item lets the user activate that skin on the desktop pet overlay (through `preferences.activeMascot` / `resolvePetMascot()`).
- When Game Mode is ON and `isDesktop()` is true, a **Level-Up** emits `petSignal({ event: "timerFinish", quote: "Level " + newLevel + ".", quoteKind: "chat" })` (reusing the existing `jumping` animation state without adding a new `PetAnimationState` or breaking `pet-config.test.ts`).

---

## 6. Data Model, Supabase Schema & Edge Function

### 6.1 Database Migration (`supabase/migrations/<timestamp>_character_rpg.sql`)

Three tables, all protected with strict RLS (`auth.uid() = user_id`):

```sql
-- 1. Character profile, progression, appearance, equipped loadout, and inventory
CREATE TABLE character_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT 'Focus Explorer',
    archetype TEXT NOT NULL DEFAULT 'artisan'
        CHECK (archetype IN ('artisan', 'architect', 'alchemist', 'ranger')),
    title_id TEXT NOT NULL DEFAULT 'title_apprentice',
    total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
    gold INTEGER NOT NULL DEFAULT 0 CHECK (gold >= 0),
    lifetime_gold INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_gold >= 0),
    streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
    longest_streak_days INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak_days >= 0),
    last_active_date DATE,
    streak_grace_tokens INTEGER NOT NULL DEFAULT 0 CHECK (streak_grace_tokens BETWEEN 0 AND 2),
    appearance JSONB NOT NULL DEFAULT '{}'::jsonb,
    equipped JSONB NOT NULL DEFAULT '{}'::jsonb,
    owned_item_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
    unlocked_milestone_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Immutable, idempotent reward & spending ledger
CREATE TABLE character_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN (
        'task_complete',
        'session_confirm',
        'manual_session',
        'level_up_bonus',
        'milestone_claim',
        'loot_drop',
        'shop_purchase',
        'custom_reward_redeem'
    )),
    source_id TEXT,
    xp_delta INTEGER NOT NULL DEFAULT 0,
    gold_delta INTEGER NOT NULL DEFAULT 0,
    item_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, idempotency_key)
);

-- 3. User-defined real-life rewards (Habitica custom rewards)
CREATE TABLE character_custom_rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    notes TEXT,
    cost_gold INTEGER NOT NULL CHECK (cost_gold >= 1 AND cost_gold <= 100000),
    icon TEXT NOT NULL DEFAULT 'Gift',
    redeem_count INTEGER NOT NULL DEFAULT 0 CHECK (redeem_count >= 0),
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_character_ledger_user_created
    ON character_ledger (user_id, created_at DESC);
CREATE INDEX idx_character_custom_rewards_user
    ON character_custom_rewards (user_id) WHERE NOT archived;

ALTER TABLE character_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_custom_rewards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own character profile" ON character_profiles
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read and insert own character ledger" ON character_ledger
    FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own character ledger" ON character_ledger
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own custom rewards" ON character_custom_rewards
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_character_profiles_updated_at
    BEFORE UPDATE ON character_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_character_custom_rewards_updated_at
    BEFORE UPDATE ON character_custom_rewards
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

### 6.2 Edge Function (`supabase/functions/character/index.ts`)

Follows `supabase/functions/CLAUDE.md` (`withCors`, `handleCors`, `getSupabaseClient`, auth guard, `user_id` filter):

| Method & Route | Purpose |
| --- | --- |
| `GET /character` | Fetch (or lazily initialize with starter items) `character_profiles`, recent 50 `character_ledger` rows, and active `character_custom_rewards`. |
| `PUT /character/profile` | Update `displayName`, `archetype`, `titleId`, `appearance`, or `equipped` (validates every equipped item ID is in `owned_item_ids` or is a starter item). |
| `POST /character/award` | Idempotent reward grant (`idempotencyKey`, `eventType`, `sourceId`, `xpDelta`, `goldDelta`, `itemId`, `streakUpdate`, `metadata`). Inserts into `character_ledger` with `ON CONFLICT DO NOTHING`; only mutates `character_profiles` if the ledger row was newly inserted. Returns `{ applied: boolean, profile, entry }`. |
| `POST /character/purchase` | Validates item exists in server catalog allowlist, checks `minLevel`, checks not already owned, checks `gold >= priceGold`, deducts Gold, appends to `owned_item_ids`, writes `shop_purchase` ledger row. |
| `POST /character/rewards` | Create a custom user reward (`title`, `notes`, `costGold`, `icon`). |
| `PUT /character/rewards/:id` | Edit or archive a custom user reward. |
| `POST /character/rewards/:id/redeem` | Deduct `cost_gold`, increment `redeem_count`, write `custom_reward_redeem` ledger row. |

---

## 7. Store, Sync & Integration Seams

### 7.1 New Zustand Slice (`src/lib/store/slices/character.ts`)

Mounted in `src/lib/store-supabase.ts` alongside `createPreferencesSlice`, `createEntitiesSlice`, and `createSessionsSlice`:

- **State fields:**
  - `character: CharacterProfile | null`
  - `characterLedger: CharacterLedgerEntry[]`
  - `customRewards: CustomReward[]`
  - `characterLoaded: boolean`
  - `lastRewardEvent: RewardToastPayload | null` (transient UI notification state; not persisted)
- **Actions:**
  - `loadCharacter()` — called lazily when `gameModeEnabled` is true on sign-in (`loadAll`) or immediately when the user toggles Game Mode ON.
  - `updateCharacterCustomization(patch)` — optimistic update of `appearance` / `equipped` / `displayName` / `titleId`, persisted via `api.character.updateProfile()`.
  - `awardTaskCompletion(task)` — no-ops if `!preferences.gameModeEnabled`, computes deterministic reward via `src/lib/rpg/rewards.ts`, checks local `characterLedger` for `task:<id>`, applies optimistic state + `lastRewardEvent`, posts to `api.character.award()`.
  - `awardSessionConfirmation(session, isManual)` — same flow keyed by `session:<id>`.
  - `purchaseCatalogItem(itemId)` — optimistic Gold deduction + inventory addition, rolls back if server rejects.
  - `addCustomReward` / `updateCustomReward` / `deleteCustomReward` / `redeemCustomReward`.
  - `dismissRewardToast()`.
- **Persistence (`partialize` in `store-supabase.ts`):** Persist `character` and `customRewards` for instant first paint (no flash of Level 0 on reload); keep `characterLedger` and `lastRewardEvent` in memory and re-sync on `loadCharacter()`.
- **Sign-out safety:** Reset all character fields in `clearAll()` (`src/lib/store/slices/loading.ts`) so switching accounts on the same machine never leaks character state.

### 7.2 Hook Points in Existing Slices

1. **`src/lib/store/slices/entities.ts` → `setTaskStatus(id, status)`**:
   - After optimistic transition to `"done"` (and only when previous status was not `"done"`), invoke `void get().awardTaskCompletion(completedTask)` if `get().preferences?.gameModeEnabled`.
   - Must never throw or block `setTaskStatus`.
2. **`src/lib/store/slices/sessions.ts` → `confirmSession()` and `addManualSession()`**:
   - After banking the confirmed session, invoke `void get().awardSessionConfirmation(banked, isManual)` if `get().preferences?.gameModeEnabled`.
   - Must never alter `durationSeconds` or delay session persistence.
3. **`src/components/DesktopShell.tsx`**:
   - Subscribe to `lastRewardEvent` when `isDesktop() && preferences.gameModeEnabled`. On `leveledUp: true`, trigger a non-intrusive `petSignal` jump (respecting quiet hours).

---

## 8. UI & UX Specification

All pages wrap with `<AuthGuard>` and compose `PageLayout` / `PageHeader` / `PageToolbar` / `PageContent` from `src/components/layout/`.

### 8.1 Character Hub (`/character` — `src/app/character/page.tsx`)

Top-level segmented tabs (sliding indicator per `Docs/design.md`):

1. **Profile**
   - Two-column desktop layout (stacked on mobile):
     - **Left: Character Stage Card** (`bg-surface rounded-lg`) — Large `CharacterAvatar` (`220px`), character name, equipped title badge, Archetype pill, Level badge, XP bar (`145 / 260 XP`), Gold balance (`Geist Mono`), Streak pill + Grace Token indicators, and a quick `"Customize"` CTA.
     - **Right: Attributes & Activity** — 4 Attribute cards (`Focus`, `Craft`, `Momentum`, `Consistency`) with breakdowns (base + gear bonus), active set bonus preview, and the recent Reward Ledger feed (`+40 XP · +22 G — Completed "Ship invoice export"`).
2. **Wardrobe**
   - Split preview (sticky `CharacterAvatar` stage on left, slot tabs + item grid on right).
   - **Body & Face group:** Skin tone swatches, Hair style, Hair color, Expression.
   - **Outfit & Gear group:** Headwear, Eyewear, Top/Outfit, Bottoms, Back/Cloak, Held Item, Background Scene, Companion, Desktop Pet Skin.
   - Locked items can be previewed on the character with a `"Unlock in Shop (120 G)"` or `"Rare drop"` footer action (try-before-you-buy).
3. **Shop & Rewards**
   - Sub-tabs: **Gear Shop** (filterable by slot & affordability, with instant preview modal) and **My Rewards** (Habitica-style custom real-life rewards with `"+ New Reward"` modal built on `src/components/ui/modal.tsx` and one-click `"Redeem"`).
4. **Collection**
   - Completion progress bar (`14 / 48 collected`), grouped into **Outfit Sets**, **Rare Collectibles**, **Desktop Pet Skins**, and **Milestones** (with claimable milestone rewards).

### 8.2 Ambient Game Mode Surfaces (Only Rendered When `gameModeEnabled === true`)

- **Sidebar Mini-Card (`src/components/character/SidebarCharacterCard.tsx`):** Compact clickable card in `Sidebar.tsx` linking to `/character`. Shows `32px` avatar, `Lv. 6`, thin XP bar, and Gold count in `Geist Mono`.
- **Reward Toast (`src/components/character/RewardToast.tsx`):** Subtle bottom-right pill (`bg-surface-raised border border-border-subtle`, `animate-dropdown-in`) showing `+25 XP · +14 G` (and item name if a loot drop or level-up occurred). Auto-dismisses in 3.5s. Respects `prefers-reduced-motion` and `gameRewardToastsEnabled`.
- **Game Mode Onboarding Prompt:** The first time a user flips **Game Mode ON**, a clean modal (`src/components/ui/modal.tsx`) lets them pick their Character Name, Archetype (`Artisan`, `Architect`, `Alchemist`, `Ranger`), and starter appearance in under 15 seconds (with a `"Skip with defaults"` button).

### 8.3 Icons & Tokens Compliance

- Add needed Phosphor icons to `src/components/ui/icon.tsx` (for example: `Sparkle`, `Sword`, `Crown`, `TShirt`, `Coins`, `Trophy`, `Gift`, `Backpack`, `Flame`, `Star`, `GameController`). Never import directly from `@phosphor-icons/react` in pages/components.
- Zero emojis anywhere in UI copy or badges.
- All colors via CSS variables (`--accent`, `--success`, `--surface`, `--surface-raised`, `--text-primary`, `--border-subtle`).

---

## 9. Phased Implementation Milestones

| Milestone | Scope | Key Files | Done When |
| --- | --- | --- | --- |
| **M0 — Pure RPG Engine & Catalog** | Types, XP/level curves, task/session reward calculators, anti-farm caps, deterministic loot roller, starter + shop + collectible catalog, streak + grace token logic. | `src/lib/rpg/types.ts`, `src/lib/rpg/progression.ts`, `src/lib/rpg/rewards.ts`, `src/lib/rpg/catalog.ts`, `src/lib/rpg/*.test.ts` | 100% pure, zero store/DOM imports, comprehensive Vitest suite passing (`npm test`). |
| **M1 — Persistence, Edge Function & Store Slice** | SQL migration (`character_profiles`, `character_ledger`, `character_custom_rewards`), `supabase/functions/character/index.ts`, `api.character` in `src/lib/supabase.ts`, `src/lib/store/slices/character.ts`, `gameModeEnabled` preference in `types.ts` + `defaults.ts`, hooks in `entities.ts`, `sessions.ts`, and `loading.ts`. | `supabase/migrations/*_character_rpg.sql`, `supabase/functions/character/index.ts`, `src/lib/supabase.ts`, `src/lib/store/slices/character.ts`, `src/lib/store-supabase.ts`, `src/lib/store/slices/{entities,sessions,loading}.ts` | Toggling Game Mode ON/OFF works; completing a task or confirming a session awards XP/Gold idempotently; sign-out clears state; unit tests cover store transitions & idempotency. |
| **M2 — Layered Paper-Doll Renderer** | `CharacterAvatar` SVG composition engine (`160×160` grid) + full set of starter & shop layers (skin, expressions, 8 hair styles, tops, bottoms, headwear, eyewear, back, held items, backgrounds, companions) with Dark/Light/Analog theme support. | `src/components/character/CharacterAvatar.tsx`, `src/components/character/layers/*.tsx` | Every catalog item renders cleanly at `xs`, `sm`, `md`, and `lg` sizes with zero broken layers across Dark, Light, and Analog modes. |
| **M3 — Character Hub, Side Mode Toggle & HUD** | `/character` page (Profile, Wardrobe, Shop & Custom Rewards, Collection tabs), `Sidebar.tsx` + `MobileNav.tsx` Game Mode toggle & mini-card, `Settings` section, First-time Setup Modal, `RewardToast`. | `src/app/character/page.tsx`, `src/components/character/*.tsx`, `src/components/Sidebar.tsx`, `src/components/MobileNav.tsx`, `src/app/settings/page.tsx`, `src/components/ui/icon.tsx` | Full end-to-end flow works on desktop & mobile viewports (`390px` and `1440px`); Game Mode OFF leaves existing screens completely unchanged. |
| **M4 — Desktop Pet Bridge & Unlockable Skins** | Connect unlocked `petSkin` items to Settings / Wardrobe preset selection, wire level-up jump signal in `DesktopShell.tsx`, verify `pet-config.test.ts` and `npm run validate:pet`. | `src/components/DesktopShell.tsx`, `public/pet/pet.js` (if adding new stock skin preset), `src/lib/pet-config.test.ts` | Unlocked pet skin switches cleanly on desktop; `npm run validate:pet` and `npm test` pass with zero regressions. |

---

## 10. Verification & Quality Gate

Before any milestone ships:

```bash
npm test                 # Vitest suite including src/lib/rpg/*.test.ts & pet-config.test.ts
npm run lint             # ESLint clean
npm run build            # Next.js production build succeeds
npm run validate:pet     # Required whenever M4 touches pet presets/atlases
```

Manual checks (M2–M4):
1. **Game Mode OFF:** Verify Sidebar, MobileNav, Tasks, Timer, Dashboard, and Report have zero RPG chrome.
2. **Game Mode ON → First Setup:** Verify onboarding modal runs once, initializes starter loadout, and persists across reload.
3. **Anti-farm idempotency:** Mark a task `done`, then `todo`, then `done` again — verify XP/Gold only grants once.
4. **Wardrobe & Shop:** Buy an item, equip it, refresh the page — verify Gold deduction and equipped clothing persist.
5. **Custom Rewards:** Create a custom real-life reward, redeem it, verify Gold deducts and ledger logs it.
6. **Themes & Responsive:** Check `/character` at `1440px` and `390px` in Dark, Light, and Analog modes.
