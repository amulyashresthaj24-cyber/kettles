-- Time entries keep pointing at deleted projects.
--
-- sessions.project_id is ON DELETE SET NULL, so the column clears when a
-- project is deleted, but the client can still read JSONB `data.projectId`.
-- Reports then keep grouping those hours under a project that is gone.
--
-- The logged time is kept; only the dangling reference goes.

CREATE OR REPLACE FUNCTION public.session_data_without_project(d JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT d - 'projectId';
$$;

CREATE OR REPLACE FUNCTION public.clear_deleted_project_from_sessions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.sessions
    SET data = public.session_data_without_project(data)
    WHERE user_id = OLD.user_id
      AND data ->> 'projectId' = OLD.id::text;
    RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_deleted_project_from_sessions() FROM PUBLIC;

DROP TRIGGER IF EXISTS clear_deleted_project_from_sessions ON public.projects;
CREATE TRIGGER clear_deleted_project_from_sessions
    AFTER DELETE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.clear_deleted_project_from_sessions();

-- One-off: references already left behind by earlier deletes.
UPDATE public.sessions s
SET data = public.session_data_without_project(s.data)
WHERE s.project_id IS NULL
  AND coalesce(s.data ->> 'projectId', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = s.data ->> 'projectId');
