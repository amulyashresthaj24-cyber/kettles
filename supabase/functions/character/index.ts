import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { getSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors, withCors } from '../_shared/cors.ts';
import {
  formatEntityResponse,
  publicErrorMessage,
  isMissingRow,
  readJsonBody,
  validateRequired,
  validateUUID,
} from '../_shared/validators.ts';
import { fetchAllPages } from '../_shared/paging.ts';
import {
  advanceStreak,
  calculateSessionReward,
  calculateTaskReward,
  awardSessionActiveAt,
  awardTaskCompletedAt,
  isAwardableConfirmedSession,
  isAwardActiveDate,
  levelBonusForAward,
  momentumAttributeForAward,
} from '../_shared/character-rewards.ts';
import {
  MAX_SINGLE_AWARD_GOLD,
  MAX_SINGLE_AWARD_XP,
  MAX_SINGLE_LEVEL_BONUS_GOLD,
  SERVER_CATALOG_BY_ID,
  SERVER_DEFAULT_APPEARANCE,
  SERVER_DEFAULT_EQUIPPED,
  SERVER_EQUIP_SLOTS,
  SERVER_STARTER_ITEM_IDS,
  VALID_ARCHETYPES,
  VALID_AWARD_EVENT_TYPES,
  VALID_EXPRESSIONS,
  VALID_HAIR_COLORS,
  VALID_HAIR_STYLES,
  VALID_SKIN_TONES,
  serverLevelFromXp,
  validWardrobeStyle,
  validateServerEquippedPatch,
} from '../_shared/character-catalog.ts';

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9:_-]{3,128}$/;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

function toMillis(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value) {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

function mapProfileRow(row: Record<string, any>) {
  const owned = Array.isArray(row.owned_item_ids) ? row.owned_item_ids : [];
  const mergedOwned = Array.from(new Set([...SERVER_STARTER_ITEM_IDS, ...owned]));
  return {
    displayName: typeof row.display_name === 'string' && row.display_name.trim()
      ? row.display_name
      : 'Focus Explorer',
    archetype: VALID_ARCHETYPES.has(row.archetype) ? row.archetype : 'artisan',
    titleId: typeof row.title_id === 'string' && row.title_id ? row.title_id : 'title_apprentice',
    totalXp: Number(row.total_xp) || 0,
    gold: Number(row.gold) || 0,
    lifetimeGold: Number(row.lifetime_gold) || 0,
    streakDays: Number(row.streak_days) || 0,
    longestStreakDays: Number(row.longest_streak_days) || 0,
    lastActiveDate: typeof row.last_active_date === 'string' ? row.last_active_date : null,
    streakGraceTokens: Number(row.streak_grace_tokens) || 0,
    appearance: {
      ...SERVER_DEFAULT_APPEARANCE,
      ...(row.appearance && typeof row.appearance === 'object' ? row.appearance : {}),
    },
    equipped: {
      ...SERVER_DEFAULT_EQUIPPED,
      ...(row.equipped && typeof row.equipped === 'object' ? row.equipped : {}),
    },
    ownedItemIds: mergedOwned,
    unlockedMilestoneIds: Array.isArray(row.unlocked_milestone_ids)
      ? row.unlocked_milestone_ids
      : [],
    updatedAt: toMillis(row.updated_at),
  };
}

function mapLedgerRow(row: Record<string, any>) {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    eventType: row.event_type,
    sourceId: row.source_id ?? null,
    xpDelta: Number(row.xp_delta) || 0,
    goldDelta: Number(row.gold_delta) || 0,
    itemId: row.item_id ?? null,
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    createdAt: toMillis(row.created_at) ?? Date.now(),
  };
}

function mapCustomRewardRow(row: Record<string, any>) {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? undefined,
    costGold: Number(row.cost_gold) || 1,
    icon: row.icon || 'Gift',
    redeemCount: Number(row.redeem_count) || 0,
    archived: Boolean(row.archived),
    createdAt: toMillis(row.created_at),
    updatedAt: toMillis(row.updated_at),
  };
}

async function ensureProfileRow(supabase: any, userId: string, fallbackName?: string) {
  const { data: existing, error: readErr } = await supabase
    .from('character_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (readErr) throw readErr;
  if (existing) return existing;

  const { data: created, error: insertErr } = await supabase
    .from('character_profiles')
    .upsert(
      {
        user_id: userId,
        display_name: fallbackName?.trim() || 'Focus Explorer',
        archetype: 'artisan',
        title_id: 'title_apprentice',
        appearance: SERVER_DEFAULT_APPEARANCE,
        equipped: SERVER_DEFAULT_EQUIPPED,
        owned_item_ids: SERVER_STARTER_ITEM_IDS,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (insertErr) throw insertErr;
  return created;
}

serve(withCors(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const supabase = getSupabaseClient(req);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const url = new URL(req.url);
  const pathParts = url.pathname.split('/').filter(Boolean);
  // Normalize route segments after "character"
  const fnIdx = pathParts.lastIndexOf('character');
  const sub = fnIdx >= 0 ? pathParts.slice(fnIdx + 1) : [];

  try {
    // GET /character — bootstrap profile, recent ledger, and custom rewards
    if (req.method === 'GET' && sub.length === 0) {
      const displayName =
        typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : typeof user.user_metadata?.name === 'string'
            ? user.user_metadata.name
            : undefined;

      const profileRow = await ensureProfileRow(supabase, user.id, displayName);

      const [{ data: ledgerRows, error: ledgerErr }, { data: rewardRows, error: rewardsErr }, keyRows] =
        await Promise.all([
          supabase
            .from('character_ledger')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('character_custom_rewards')
            .select('*')
            .eq('user_id', user.id)
            .eq('archived', false)
            .order('created_at', { ascending: false }),
          fetchAllPages((from, to) =>
            supabase
              .from('character_ledger')
              .select('idempotency_key')
              .eq('user_id', user.id)
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
              .range(from, to)
          ),
        ]);

      if (ledgerErr) throw ledgerErr;
      if (rewardsErr) throw rewardsErr;

      const ledger = (ledgerRows || []).map(mapLedgerRow);
      return jsonResponse({
        profile: mapProfileRow(profileRow),
        ledger,
        customRewards: (rewardRows || []).map(mapCustomRewardRow),
        awardedKeys: keyRows
          .map((row: { idempotency_key?: string }) => row.idempotency_key)
          .filter((key: string | undefined): key is string => !!key),
      });
    }

    // PUT /character/profile — update customization / display name / archetype / equipped items
    if (req.method === 'PUT' && sub.length === 1 && sub[0] === 'profile') {
      const parsed = await readJsonBody(req);
      if (parsed.error) {
        return jsonResponse(
          { error: parsed.error },
          parsed.error === 'Request too large' ? 413 : 400
        );
      }
      const body = parsed.body || {};
      const currentRow = await ensureProfileRow(supabase, user.id);
      const currentProfile = mapProfileRow(currentRow);

      const updateData: Record<string, unknown> = {};

      if (body.displayName !== undefined) {
        if (typeof body.displayName !== 'string' || !body.displayName.trim()) {
          return jsonResponse({ error: 'Invalid displayName' }, 400);
        }
        updateData.display_name = body.displayName.trim().slice(0, 48);
      }

      if (body.archetype !== undefined) {
        if (typeof body.archetype !== 'string' || !VALID_ARCHETYPES.has(body.archetype)) {
          return jsonResponse({ error: 'Invalid archetype' }, 400);
        }
        updateData.archetype = body.archetype;
      }

      if (body.titleId !== undefined) {
        if (typeof body.titleId !== 'string') {
          return jsonResponse({ error: 'Invalid titleId' }, 400);
        }
        const titleItem = SERVER_CATALOG_BY_ID.get(body.titleId);
        if (!titleItem || titleItem.slot !== 'title') {
          return jsonResponse({ error: 'Invalid titleId' }, 400);
        }
        if (
          titleItem.acquisition !== 'starter' &&
          !currentProfile.ownedItemIds.includes(body.titleId)
        ) {
          return jsonResponse({ error: 'Invalid titleId: not owned' }, 400);
        }
        updateData.title_id = body.titleId;
      }

      if (body.appearance !== undefined) {
        if (!body.appearance || typeof body.appearance !== 'object' || Array.isArray(body.appearance)) {
          return jsonResponse({ error: 'Invalid appearance' }, 400);
        }
        const nextAppearance = { ...currentProfile.appearance };
        if (body.appearance.skinTone !== undefined) {
          if (!VALID_SKIN_TONES.has(body.appearance.skinTone)) {
            return jsonResponse({ error: 'Invalid skinTone' }, 400);
          }
          nextAppearance.skinTone = body.appearance.skinTone;
        }
        if (body.appearance.hairStyle !== undefined) {
          if (!VALID_HAIR_STYLES.has(body.appearance.hairStyle)) {
            return jsonResponse({ error: 'Invalid hairStyle' }, 400);
          }
          nextAppearance.hairStyle = body.appearance.hairStyle;
        }
        if (body.appearance.hairColor !== undefined) {
          if (!VALID_HAIR_COLORS.has(body.appearance.hairColor)) {
            return jsonResponse({ error: 'Invalid hairColor' }, 400);
          }
          nextAppearance.hairColor = body.appearance.hairColor;
        }
        if (body.appearance.expression !== undefined) {
          if (!VALID_EXPRESSIONS.has(body.appearance.expression)) {
            return jsonResponse({ error: 'Invalid expression' }, 400);
          }
          nextAppearance.expression = body.appearance.expression;
        }
        if (body.appearance.style !== undefined) {
          if (body.appearance.style !== null && !validWardrobeStyle(body.appearance.style)) {
            return jsonResponse({ error: 'Invalid wardrobe style' }, 400);
          }
          nextAppearance.style = body.appearance.style;
        }
        updateData.appearance = nextAppearance;
      }

      if (body.equipped !== undefined) {
        if (!body.equipped || typeof body.equipped !== 'object' || Array.isArray(body.equipped)) {
          return jsonResponse({ error: 'Invalid equipped loadout' }, 400);
        }
        const equipErr = validateServerEquippedPatch(body.equipped, currentProfile.ownedItemIds);
        if (equipErr) {
          return jsonResponse({ error: equipErr }, 400);
        }
        updateData.equipped = { ...currentProfile.equipped, ...body.equipped };
      }

      if (Object.keys(updateData).length === 0) {
        return jsonResponse({ profile: currentProfile });
      }

      const { data: updated, error: updateErr } = await supabase
        .from('character_profiles')
        .update(updateData)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (updateErr) throw updateErr;
      return jsonResponse({ profile: mapProfileRow(updated) });
    }

    // POST /character/award — atomic idempotent positive-only reward grant
    if (req.method === 'POST' && sub.length === 1 && sub[0] === 'award') {
      const parsed = await readJsonBody(req);
      if (parsed.error) {
        return jsonResponse(
          { error: parsed.error },
          parsed.error === 'Request too large' ? 413 : 400
        );
      }
      const body = parsed.body || {};

      if (typeof body.idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_RE.test(body.idempotencyKey)) {
        return jsonResponse({ error: 'Invalid idempotencyKey' }, 400);
      }
      if (typeof body.eventType !== 'string' || !VALID_AWARD_EVENT_TYPES.has(body.eventType)) {
        return jsonResponse({ error: 'Invalid eventType' }, 400);
      }
      if (body.eventType === 'milestone_claim') {
        return jsonResponse({ error: 'Milestone claims are not available' }, 400);
      }
      if (typeof body.sourceId !== 'string' || !validateUUID(body.sourceId)) {
        return jsonResponse({ error: 'Invalid sourceId' }, 400);
      }

      const expectedKey =
        body.eventType === 'task_complete' ? `task:${body.sourceId}` : `session:${body.sourceId}`;
      if (body.idempotencyKey !== expectedKey) {
        return jsonResponse({ error: 'Invalid idempotencyKey' }, 400);
      }

      const activeDate =
        typeof body.activeDate === 'string' && DATE_KEY_RE.test(body.activeDate)
          ? body.activeDate
          : new Date().toISOString().slice(0, 10);
      const profileRow = await ensureProfileRow(supabase, user.id);
      const profile = mapProfileRow(profileRow);
      const streak = advanceStreak(
        {
          streakDays: profile.streakDays,
          longestStreakDays: profile.longestStreakDays,
          lastActiveDate: profile.lastActiveDate,
          streakGraceTokens: profile.streakGraceTokens,
        },
        activeDate
      );
      // Match the client: reward math uses the streak already on the profile.
      // The advanced streak is what gets stored after this award.
      const momentumAttribute = momentumAttributeForAward({
        streakDays: profile.streakDays,
        archetype: profile.archetype,
        equipped: profile.equipped,
      });

      // Daily caps count awards on `activeDate`. A retry can arrive after the
      // usual three-day window, so the read has to reach that day as well.
      const activeDayStart = Date.parse(`${activeDate}T00:00:00.000Z`);
      const ledgerSince = new Date(
        Math.min(Date.now() - 3 * 24 * 60 * 60 * 1000, activeDayStart - 24 * 60 * 60 * 1000)
      ).toISOString();
      const ledgerRows = await fetchAllPages((from, to) =>
        supabase
          .from('character_ledger')
          .select('event_type, metadata, created_at')
          .eq('user_id', user.id)
          .gte('created_at', ledgerSince)
          .order('created_at', { ascending: false })
          .range(from, to)
      );

      let computed: { xpDelta: number; goldDelta: number; droppedItemId: string | null; blocksAwarded: number };
      if (body.eventType === 'task_complete') {
        const { data: taskRow, error: taskErr } = await supabase
          .from('tasks')
          .select('*')
          .eq('id', body.sourceId)
          .eq('user_id', user.id)
          .maybeSingle();
        if (taskErr) throw taskErr;
        if (!taskRow) return jsonResponse({ error: 'Task not found' }, 404);
        const taskData = taskRow.data && typeof taskRow.data === 'object' ? taskRow.data : {};
        if (taskData.status !== 'done') {
          return jsonResponse({ error: 'Task is not complete' }, 400);
        }
        if (!isAwardActiveDate(activeDate, awardTaskCompletedAt(taskRow))) {
          return jsonResponse({ error: 'Invalid activeDate' }, 400);
        }
        const tasksRewardedToday = ledgerRows.filter((entry: { event_type?: string; metadata?: { activeDate?: string }; created_at?: string }) => {
          if (entry.event_type !== 'task_complete') return false;
          const entryDate =
            typeof entry.metadata?.activeDate === 'string'
              ? entry.metadata.activeDate
              : String(entry.created_at ?? '').slice(0, 10);
          return entryDate === activeDate;
        }).length;
        computed = calculateTaskReward({
          taskId: body.sourceId,
          urgency: typeof taskData.urgency === 'string' ? taskData.urgency : 'normal',
          estimateMinutes: Number(taskData.estimateMinutes) || 0,
          streakDays: profile.streakDays,
          tasksRewardedToday,
          ownedItemIds: profile.ownedItemIds,
          momentumAttribute,
        });
      } else {
        const { data: sessionRow, error: sessionErr } = await supabase
          .from('sessions')
          .select('*')
          .eq('id', body.sourceId)
          .eq('user_id', user.id)
          .maybeSingle();
        if (sessionErr) throw sessionErr;
        if (!sessionRow) return jsonResponse({ error: 'Session not found' }, 404);
        const sessionData = sessionRow.data && typeof sessionRow.data === 'object' ? sessionRow.data : {};
        if (!isAwardActiveDate(activeDate, awardSessionActiveAt(sessionRow))) {
          return jsonResponse({ error: 'Invalid activeDate' }, 400);
        }
        if (!isAwardableConfirmedSession(sessionRow)) {
          return jsonResponse({ error: 'Session is not confirmed' }, 400);
        }
        const isManual = body.eventType === 'manual_session' || sessionData.source === 'manual';
        if (body.eventType === 'session_confirm' && sessionData.source === 'manual') {
          return jsonResponse({ error: 'Invalid eventType for this session' }, 400);
        }
        let focusBlocksRewardedToday = 0;
        for (const entry of ledgerRows as Array<{ event_type?: string; metadata?: { activeDate?: string; blocksAwarded?: number }; created_at?: string }>) {
          if (entry.event_type !== 'session_confirm' && entry.event_type !== 'manual_session') continue;
          const entryDate =
            typeof entry.metadata?.activeDate === 'string'
              ? entry.metadata.activeDate
              : String(entry.created_at ?? '').slice(0, 10);
          if (entryDate !== activeDate) continue;
          const blocks = Number(entry.metadata?.blocksAwarded ?? 0);
          if (Number.isFinite(blocks) && blocks > 0) focusBlocksRewardedToday += blocks;
        }
        const repairedDuration = Number(formatEntityResponse(sessionRow)?.durationSeconds);
        computed = calculateSessionReward({
          sessionId: body.sourceId,
          durationSeconds: Number.isFinite(repairedDuration) ? repairedDuration : 0,
          estimateMinutes: Number(sessionData.estimateMinutes) || 0,
          isManual,
          streakDays: profile.streakDays,
          focusBlocksRewardedToday,
          ownedItemIds: profile.ownedItemIds,
          momentumAttribute,
        });
      }

      const xpDelta = computed.xpDelta;
      const goldDelta = computed.goldDelta;
      const levelBonusGold = levelBonusForAward(profile.totalXp, xpDelta);
      const itemId = computed.droppedItemId;
      if (xpDelta > MAX_SINGLE_AWARD_XP || goldDelta > MAX_SINGLE_AWARD_GOLD || levelBonusGold > MAX_SINGLE_LEVEL_BONUS_GOLD) {
        return jsonResponse({ error: 'Award exceeds the allowed amount' }, 400);
      }
      if (itemId) {
        const entry = SERVER_CATALOG_BY_ID.get(itemId);
        if (!entry || entry.acquisition !== 'drop') {
          return jsonResponse({ error: 'Invalid itemId for award' }, 400);
        }
      }

      const metadata =
        body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
          ? { ...body.metadata, activeDate, blocksAwarded: computed.blocksAwarded }
          : { activeDate, blocksAwarded: computed.blocksAwarded };

      const { data: rpcResult, error: rpcErr } = await supabase.rpc('award_character_reward', {
        p_idempotency_key: body.idempotencyKey,
        p_event_type: body.eventType,
        p_source_id: body.sourceId,
        p_xp_delta: xpDelta,
        p_gold_delta: goldDelta,
        p_level_bonus_gold: levelBonusGold,
        p_item_id: itemId,
        p_active_date: activeDate,
        p_streak_days: streak.streakDays,
        p_longest_streak_days: streak.longestStreakDays,
        p_streak_grace_tokens: streak.streakGraceTokens,
        p_metadata: metadata,
      });

      if (rpcErr) throw rpcErr;

      return jsonResponse({
        applied: Boolean(rpcResult?.applied),
        profile: mapProfileRow(rpcResult.profile),
        entry: rpcResult?.entry ? mapLedgerRow(rpcResult.entry) : null,
      });
    }

    // POST /character/purchase — atomic catalog item purchase
    if (req.method === 'POST' && sub.length === 1 && sub[0] === 'purchase') {
      const parsed = await readJsonBody(req);
      if (parsed.error) {
        return jsonResponse(
          { error: parsed.error },
          parsed.error === 'Request too large' ? 413 : 400
        );
      }
      const body = parsed.body || {};
      const itemId = typeof body.itemId === 'string' ? body.itemId : '';
      const catalogItem = SERVER_CATALOG_BY_ID.get(itemId);

      if (!catalogItem || catalogItem.acquisition !== 'shop' || typeof catalogItem.priceGold !== 'number') {
        return jsonResponse({ error: 'Invalid shop itemId' }, 400);
      }

      const currentRow = await ensureProfileRow(supabase, user.id);
      const currentProfile = mapProfileRow(currentRow);
      if (catalogItem.minLevel && serverLevelFromXp(currentProfile.totalXp) < catalogItem.minLevel) {
        return jsonResponse({ error: `Invalid purchase: requires level ${catalogItem.minLevel}` }, 400);
      }

      const autoEquip = body.autoEquip !== false;
      const equipSlot =
        autoEquip && (SERVER_EQUIP_SLOTS as readonly string[]).includes(catalogItem.slot)
          ? catalogItem.slot
          : null;

      const { data: rpcResult, error: rpcErr } = await supabase.rpc('purchase_character_item', {
        p_item_id: catalogItem.id,
        p_price_gold: catalogItem.priceGold,
        p_equip_slot: equipSlot,
        p_is_title: autoEquip && catalogItem.slot === 'title',
        p_item_name: catalogItem.name,
      });

      if (rpcErr) {
        if (/Invalid purchase/i.test(rpcErr.message || '')) {
          return jsonResponse({ error: rpcErr.message }, 400);
        }
        throw rpcErr;
      }

      return jsonResponse({
        profile: mapProfileRow(rpcResult.profile),
        entry: mapLedgerRow(rpcResult.entry),
      });
    }

    // POST /character/rewards — create custom real-life reward
    if (req.method === 'POST' && sub.length === 1 && sub[0] === 'rewards') {
      const parsed = await readJsonBody(req);
      if (parsed.error) {
        return jsonResponse(
          { error: parsed.error },
          parsed.error === 'Request too large' ? 413 : 400
        );
      }
      const body = parsed.body || {};
      const missing = validateRequired(body, ['title']);
      if (missing) return jsonResponse({ error: missing }, 400);

      const costGold = Math.floor(Number(body.costGold));
      if (!Number.isFinite(costGold) || costGold < 1 || costGold > 100_000) {
        return jsonResponse({ error: 'Invalid costGold' }, 400);
      }

      const { data, error } = await supabase
        .from('character_custom_rewards')
        .insert({
          user_id: user.id,
          title: String(body.title).trim().slice(0, 80),
          notes: typeof body.notes === 'string' && body.notes.trim()
            ? body.notes.trim().slice(0, 240)
            : null,
          cost_gold: costGold,
          icon: typeof body.icon === 'string' && body.icon.trim()
            ? body.icon.trim().slice(0, 32)
            : 'Gift',
        })
        .select('*')
        .single();

      if (error) throw error;
      return jsonResponse({ reward: mapCustomRewardRow(data) }, 201);
    }

    // PUT /character/rewards/:id — update or archive custom reward
    if (req.method === 'PUT' && sub.length === 2 && sub[0] === 'rewards') {
      const rewardId = sub[1];
      if (!validateUUID(rewardId)) {
        return jsonResponse({ error: 'Invalid reward ID' }, 400);
      }
      const parsed = await readJsonBody(req);
      if (parsed.error) {
        return jsonResponse(
          { error: parsed.error },
          parsed.error === 'Request too large' ? 413 : 400
        );
      }
      const body = parsed.body || {};
      const updateData: Record<string, unknown> = {};

      if (body.title !== undefined) {
        if (typeof body.title !== 'string' || !body.title.trim()) {
          return jsonResponse({ error: 'Invalid title' }, 400);
        }
        updateData.title = body.title.trim().slice(0, 80);
      }
      if (body.notes !== undefined) {
        updateData.notes =
          typeof body.notes === 'string' && body.notes.trim()
            ? body.notes.trim().slice(0, 240)
            : null;
      }
      if (body.costGold !== undefined) {
        const costGold = Math.floor(Number(body.costGold));
        if (!Number.isFinite(costGold) || costGold < 1 || costGold > 100_000) {
          return jsonResponse({ error: 'Invalid costGold' }, 400);
        }
        updateData.cost_gold = costGold;
      }
      if (body.icon !== undefined && typeof body.icon === 'string' && body.icon.trim()) {
        updateData.icon = body.icon.trim().slice(0, 32);
      }
      if (body.archived !== undefined) {
        updateData.archived = Boolean(body.archived);
      }

      if (Object.keys(updateData).length === 0) {
        return jsonResponse({ error: 'No fields to update' }, 400);
      }

      const { data, error } = await supabase
        .from('character_custom_rewards')
        .update(updateData)
        .eq('id', rewardId)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error) {
        if (isMissingRow(error)) return jsonResponse({ error: 'Reward not found' }, 404);
        throw error;
      }
      return jsonResponse({ reward: mapCustomRewardRow(data) });
    }

    // POST /character/rewards/:id/redeem — atomic redemption
    if (req.method === 'POST' && sub.length === 3 && sub[0] === 'rewards' && sub[2] === 'redeem') {
      const rewardId = sub[1];
      if (!validateUUID(rewardId)) {
        return jsonResponse({ error: 'Invalid reward ID' }, 400);
      }

      const { data: rpcResult, error: rpcErr } = await supabase.rpc(
        'redeem_character_custom_reward',
        { p_reward_id: rewardId }
      );

      if (rpcErr) {
        if (/Invalid (reward|redemption)/i.test(rpcErr.message || '')) {
          return jsonResponse({ error: rpcErr.message }, 400);
        }
        throw rpcErr;
      }

      return jsonResponse({
        profile: mapProfileRow(rpcResult.profile),
        reward: mapCustomRewardRow(rpcResult.reward),
        entry: mapLedgerRow(rpcResult.entry),
      });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  } catch (error: unknown) {
    return jsonResponse({ error: publicErrorMessage(error) }, 500);
  }
}));
