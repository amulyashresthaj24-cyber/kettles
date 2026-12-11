-- Password attempts on shared reports, counted in Postgres.
--
-- The report-shares function used to count wrong passwords in an in-memory
-- Map. That reset on every cold start and was not shared between instances,
-- so the limit was only as strong as the isolate's lifetime. Counting here
-- makes it hold across restarts and instances.
--
-- client_key is a SHA-256 of the caller's IP, computed by the function: the
-- table never stores a raw address.

CREATE TABLE IF NOT EXISTS public.report_share_password_attempts (
    share_id UUID NOT NULL REFERENCES public.report_shares(id) ON DELETE CASCADE,
    client_key TEXT NOT NULL,
    fail_count INTEGER NOT NULL DEFAULT 0,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (share_id, client_key)
);

-- No policies: only the service role (which bypasses RLS) reads or writes it.
ALTER TABLE public.report_share_password_attempts ENABLE ROW LEVEL SECURITY;

-- True while this caller may still try a password on this share.
CREATE OR REPLACE FUNCTION public.report_share_password_allowed(
    p_share_id UUID,
    p_client_key TEXT,
    p_window_seconds INTEGER,
    p_max_fails INTEGER
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT NOT EXISTS (
        SELECT 1
        FROM public.report_share_password_attempts a
        WHERE a.share_id = p_share_id
          AND a.client_key = p_client_key
          AND a.window_started_at > NOW() - make_interval(secs => p_window_seconds)
          AND a.fail_count >= p_max_fails
    );
$$;

-- Count one wrong password. A window that has run out starts over at 1.
-- Returns the failures counted in the current window.
CREATE OR REPLACE FUNCTION public.record_report_share_password_failure(
    p_share_id UUID,
    p_client_key TEXT,
    p_window_seconds INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    INSERT INTO public.report_share_password_attempts AS a
        (share_id, client_key, fail_count, window_started_at)
    VALUES (p_share_id, p_client_key, 1, NOW())
    ON CONFLICT (share_id, client_key) DO UPDATE SET
        fail_count = CASE
            WHEN a.window_started_at <= NOW() - make_interval(secs => p_window_seconds) THEN 1
            ELSE a.fail_count + 1
        END,
        window_started_at = CASE
            WHEN a.window_started_at <= NOW() - make_interval(secs => p_window_seconds) THEN NOW()
            ELSE a.window_started_at
        END
    RETURNING fail_count INTO v_count;
    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.report_share_password_allowed(UUID, TEXT, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_report_share_password_failure(UUID, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_share_password_allowed(UUID, TEXT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_report_share_password_failure(UUID, TEXT, INTEGER) TO service_role;
