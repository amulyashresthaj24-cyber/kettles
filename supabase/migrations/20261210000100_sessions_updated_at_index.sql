-- Incremental session sync reads `WHERE user_id = $1 AND updated_at >= $2`
-- on every app load. Without this index that is a scan of the user's rows,
-- which is the cost incremental sync exists to avoid.
CREATE INDEX IF NOT EXISTS idx_sessions_user_updated_at ON public.sessions (user_id, updated_at);
