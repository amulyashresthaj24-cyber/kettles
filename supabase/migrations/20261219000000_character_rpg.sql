-- Kettles Game Mode (side mode): character progression, idempotent anti-farm
-- reward ledger, and Habitica-style custom real-life rewards.
--
-- Positive-only invariant: XP and Gold balances stay non-negative; duplicate
-- idempotency keys are ignored atomically via UNIQUE (user_id, idempotency_key).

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
    xp_delta INTEGER NOT NULL DEFAULT 0 CHECK (xp_delta >= 0),
    gold_delta INTEGER NOT NULL DEFAULT 0,
    item_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, idempotency_key)
);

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
    ON character_custom_rewards (user_id)
    WHERE NOT archived;

ALTER TABLE character_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_custom_rewards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own character profile" ON character_profiles
    FOR ALL USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own character ledger" ON character_ledger
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own character ledger" ON character_ledger
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own custom rewards" ON character_custom_rewards
    FOR ALL USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_character_profiles_updated_at
    BEFORE UPDATE ON character_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_character_custom_rewards_updated_at
    BEFORE UPDATE ON character_custom_rewards
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Atomic SECURITY INVOKER RPCs (RLS enforced for auth.uid())
-- ---------------------------------------------------------------------------

-- Idempotent positive-only reward grant. Concurrent calls with the same
-- idempotency_key cannot double-award XP, Gold, or items.
CREATE OR REPLACE FUNCTION award_character_reward(
    p_idempotency_key TEXT,
    p_event_type TEXT,
    p_source_id TEXT,
    p_xp_delta INTEGER,
    p_gold_delta INTEGER,
    p_level_bonus_gold INTEGER,
    p_item_id TEXT,
    p_active_date DATE,
    p_streak_days INTEGER,
    p_longest_streak_days INTEGER,
    p_streak_grace_tokens INTEGER,
    p_metadata JSONB DEFAULT '{}'::jsonb
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_entry character_ledger%ROWTYPE;
    v_profile character_profiles%ROWTYPE;
    v_safe_xp INTEGER := GREATEST(0, COALESCE(p_xp_delta, 0));
    v_safe_gold INTEGER := GREATEST(0, COALESCE(p_gold_delta, 0));
    v_total_gold INTEGER := GREATEST(0, COALESCE(p_gold_delta, 0)) + GREATEST(0, COALESCE(p_level_bonus_gold, 0));
    v_safe_tokens INTEGER := LEAST(2, GREATEST(0, COALESCE(p_streak_grace_tokens, 0)));
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- Ensure the profile row exists before locking it.
    INSERT INTO character_profiles (user_id)
    VALUES (v_uid)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_profile
    FROM character_profiles
    WHERE user_id = v_uid
    FOR UPDATE;

    INSERT INTO character_ledger (
        user_id,
        idempotency_key,
        event_type,
        source_id,
        xp_delta,
        gold_delta,
        item_id,
        metadata
    ) VALUES (
        v_uid,
        p_idempotency_key,
        p_event_type,
        p_source_id,
        v_safe_xp,
        v_safe_gold,
        p_item_id,
        COALESCE(p_metadata, '{}'::jsonb)
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING
    RETURNING * INTO v_entry;

    IF v_entry.id IS NULL THEN
        RETURN jsonb_build_object(
            'applied', FALSE,
            'profile', to_jsonb(v_profile),
            'entry', NULL
        );
    END IF;

    UPDATE character_profiles
    SET
        total_xp = total_xp + v_safe_xp,
        gold = gold + v_total_gold,
        lifetime_gold = lifetime_gold + v_total_gold,
        streak_days = GREATEST(0, COALESCE(p_streak_days, streak_days)),
        longest_streak_days = GREATEST(longest_streak_days, COALESCE(p_longest_streak_days, streak_days)),
        last_active_date = COALESCE(GREATEST(last_active_date, p_active_date), p_active_date, last_active_date),
        streak_grace_tokens = v_safe_tokens,
        owned_item_ids = CASE
            WHEN p_item_id IS NOT NULL AND NOT (p_item_id = ANY(owned_item_ids))
            THEN array_append(owned_item_ids, p_item_id)
            ELSE owned_item_ids
        END
    WHERE user_id = v_uid
    RETURNING * INTO v_profile;

    RETURN jsonb_build_object(
        'applied', TRUE,
        'profile', to_jsonb(v_profile),
        'entry', to_jsonb(v_entry)
    );
END;
$$;

-- Atomic catalog shop purchase: checks ownership and Gold balance under row lock.
CREATE OR REPLACE FUNCTION purchase_character_item(
    p_item_id TEXT,
    p_price_gold INTEGER,
    p_equip_slot TEXT,
    p_is_title BOOLEAN DEFAULT FALSE,
    p_item_name TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_profile character_profiles%ROWTYPE;
    v_entry character_ledger%ROWTYPE;
    v_price INTEGER := GREATEST(0, COALESCE(p_price_gold, 0));
    v_key TEXT := 'shop:' || p_item_id;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    INSERT INTO character_profiles (user_id)
    VALUES (v_uid)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_profile
    FROM character_profiles
    WHERE user_id = v_uid
    FOR UPDATE;

    IF p_item_id = ANY(v_profile.owned_item_ids) THEN
        RAISE EXCEPTION 'Invalid purchase: item already owned';
    END IF;

    IF v_profile.gold < v_price THEN
        RAISE EXCEPTION 'Invalid purchase: insufficient gold';
    END IF;

    INSERT INTO character_ledger (
        user_id,
        idempotency_key,
        event_type,
        source_id,
        xp_delta,
        gold_delta,
        item_id,
        metadata
    ) VALUES (
        v_uid,
        v_key,
        'shop_purchase',
        p_item_id,
        0,
        -v_price,
        p_item_id,
        jsonb_build_object('itemName', COALESCE(p_item_name, p_item_id))
    )
    RETURNING * INTO v_entry;

    UPDATE character_profiles
    SET
        gold = gold - v_price,
        owned_item_ids = array_append(owned_item_ids, p_item_id),
        equipped = CASE
            WHEN p_equip_slot IS NOT NULL AND p_equip_slot <> ''
            THEN jsonb_set(COALESCE(equipped, '{}'::jsonb), ARRAY[p_equip_slot], to_jsonb(p_item_id), TRUE)
            ELSE equipped
        END,
        title_id = CASE
            WHEN p_is_title THEN p_item_id
            ELSE title_id
        END
    WHERE user_id = v_uid
    RETURNING * INTO v_profile;

    RETURN jsonb_build_object(
        'profile', to_jsonb(v_profile),
        'entry', to_jsonb(v_entry)
    );
END;
$$;

-- Atomic custom real-life reward redemption under row locks.
CREATE OR REPLACE FUNCTION redeem_character_custom_reward(
    p_reward_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_profile character_profiles%ROWTYPE;
    v_reward character_custom_rewards%ROWTYPE;
    v_entry character_ledger%ROWTYPE;
    v_next_count INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT * INTO v_reward
    FROM character_custom_rewards
    WHERE id = p_reward_id AND user_id = v_uid
    FOR UPDATE;

    IF v_reward.id IS NULL THEN
        RAISE EXCEPTION 'Invalid reward: not found';
    END IF;

    IF v_reward.archived THEN
        RAISE EXCEPTION 'Invalid reward: archived';
    END IF;

    INSERT INTO character_profiles (user_id)
    VALUES (v_uid)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_profile
    FROM character_profiles
    WHERE user_id = v_uid
    FOR UPDATE;

    IF v_profile.gold < v_reward.cost_gold THEN
        RAISE EXCEPTION 'Invalid redemption: insufficient gold';
    END IF;

    v_next_count := v_reward.redeem_count + 1;

    UPDATE character_custom_rewards
    SET redeem_count = v_next_count
    WHERE id = p_reward_id AND user_id = v_uid
    RETURNING * INTO v_reward;

    INSERT INTO character_ledger (
        user_id,
        idempotency_key,
        event_type,
        source_id,
        xp_delta,
        gold_delta,
        item_id,
        metadata
    ) VALUES (
        v_uid,
        'redeem:' || p_reward_id::text || ':' || v_next_count::text,
        'custom_reward_redeem',
        p_reward_id::text,
        0,
        -v_reward.cost_gold,
        NULL,
        jsonb_build_object('title', v_reward.title)
    )
    RETURNING * INTO v_entry;

    UPDATE character_profiles
    SET gold = gold - v_reward.cost_gold
    WHERE user_id = v_uid
    RETURNING * INTO v_profile;

    RETURN jsonb_build_object(
        'profile', to_jsonb(v_profile),
        'reward', to_jsonb(v_reward),
        'entry', to_jsonb(v_entry)
    );
END;
$$;
