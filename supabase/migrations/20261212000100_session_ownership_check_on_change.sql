-- Deleting a project failed with "task_id does not belong to user" whenever
-- one of its tasks had time logged.
--
-- Deleting a project deletes its tasks (tasks.project_id ON DELETE CASCADE)
-- and clears sessions.project_id (ON DELETE SET NULL). That SET NULL is an
-- UPDATE OF project_id on the session, so enforce_session_fk_ownership ran and
-- re-validated the session's task_id — a task the same statement was deleting.
-- It no longer existed, the check raised, and the whole delete rolled back.
--
-- The check exists to stop a session being pointed at someone else's task or
-- project. It now runs for the column that actually changes, and only when
-- that column gets a new value; an unchanged reference riding along on a
-- cascade is not re-checked. Inserts are checked in full, as before.

CREATE OR REPLACE FUNCTION public.enforce_session_fk_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.task_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.task_id IS DISTINCT FROM OLD.task_id OR NEW.user_id IS DISTINCT FROM OLD.user_id)
       AND NOT EXISTS (
           SELECT 1 FROM public.tasks t
           WHERE t.id = NEW.task_id AND t.user_id = NEW.user_id
       ) THEN
        RAISE EXCEPTION 'task_id does not belong to user';
    END IF;
    IF NEW.project_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.user_id IS DISTINCT FROM OLD.user_id)
       AND NOT EXISTS (
           SELECT 1 FROM public.projects p
           WHERE p.id = NEW.project_id AND p.user_id = NEW.user_id
       ) THEN
        RAISE EXCEPTION 'project_id does not belong to user';
    END IF;
    RETURN NEW;
END;
$$;
