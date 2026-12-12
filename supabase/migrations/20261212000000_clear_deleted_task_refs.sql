-- Time entries keep pointing at deleted tasks.
--
-- sessions.task_id is ON DELETE SET NULL, so the column clears when a task is
-- deleted, but the client reads the session's JSONB `data`, which kept the old
-- `taskId`. The app then saw an id with no task behind it and invented a
-- placeholder task for it, which showed up as "Untitled task" in task lists
-- and could not be deleted.
--
-- The logged time is kept; only the dangling reference goes. Reports show such
-- entries as "Unknown task", the same as before the placeholder existed.

-- Drop the task reference. A confirmed entry with no isDraft flag gets an
-- explicit false: the client treats a session with no task and no flag as a
-- draft, which would pull logged time out of the reports.
CREATE OR REPLACE FUNCTION public.session_data_without_task(d JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT CASE
        WHEN d ->> 'state' = 'confirmed' AND NOT (d ? 'isDraft')
            THEN (d - 'taskId') || jsonb_build_object('isDraft', false)
        ELSE d - 'taskId'
    END;
$$;

CREATE OR REPLACE FUNCTION public.clear_deleted_task_from_sessions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.sessions
    SET data = public.session_data_without_task(data)
    WHERE user_id = OLD.user_id
      AND data ->> 'taskId' = OLD.id::text;
    RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_deleted_task_from_sessions() FROM PUBLIC;

DROP TRIGGER IF EXISTS clear_deleted_task_from_sessions ON public.tasks;
CREATE TRIGGER clear_deleted_task_from_sessions
    AFTER DELETE ON public.tasks
    FOR EACH ROW EXECUTE FUNCTION public.clear_deleted_task_from_sessions();

-- One-off: references already left behind by earlier deletes. Only rows whose
-- task_id column is already null and whose JSONB taskId names no task.
UPDATE public.sessions s
SET data = public.session_data_without_task(s.data)
WHERE s.task_id IS NULL
  AND coalesce(s.data ->> 'taskId', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.id::text = s.data ->> 'taskId');
