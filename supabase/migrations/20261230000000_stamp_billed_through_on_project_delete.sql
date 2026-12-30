-- Deleting a project used to drop the billed-through cutoff with it.
--
-- The client copies that cutoff onto hours it already closed, but a delete
-- from another device, or a stamp that never landed, left those hours looking
-- unbilled. Invoice math still checks the session end against the cutoff, so
-- copying the date onto every closed hour of that project is enough: hours
-- after the cutoff stay open.
--
-- Hours whose project is already gone cannot recover a lost cutoff.

CREATE OR REPLACE FUNCTION public.session_data_without_project(d JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT d - 'projectId';
$$;

CREATE OR REPLACE FUNCTION public.stamp_deleted_project_billed_through(d JSONB, cutoff TEXT)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT CASE
        WHEN cutoff IS NULL OR cutoff !~ '^\d{4}-\d{2}-\d{2}$' THEN d
        WHEN d ? 'endedAt' OR coalesce(d ->> 'state', 'confirmed') = 'confirmed' THEN
            CASE
                WHEN coalesce(d ->> 'billedThrough', '') = '' OR d ->> 'billedThrough' < cutoff
                    THEN d || jsonb_build_object('billedThrough', cutoff)
                ELSE d
            END
        ELSE d
    END;
$$;

CREATE OR REPLACE FUNCTION public.clear_deleted_project_from_sessions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    cutoff TEXT := OLD.data ->> 'billedThrough';
BEGIN
    UPDATE public.sessions
    SET data = public.stamp_deleted_project_billed_through(
        public.session_data_without_project(data),
        cutoff
    )
    WHERE user_id = OLD.user_id
      AND (
        project_id = OLD.id
        OR data ->> 'projectId' = OLD.id::text
      );
    RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_deleted_project_from_sessions() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.stamp_deleted_project_billed_through(JSONB, TEXT) FROM PUBLIC;

DROP TRIGGER IF EXISTS clear_deleted_project_from_sessions ON public.projects;
CREATE TRIGGER clear_deleted_project_from_sessions
    AFTER DELETE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.clear_deleted_project_from_sessions();
