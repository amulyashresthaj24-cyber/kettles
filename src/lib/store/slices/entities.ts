/** Clients, projects and tasks, plus the current selection. */

import { isTimestampBilled, parseBilledThrough } from "../../billed";
import { findClientByNormalizedName, planProjectClientLink } from "../../clients";
import { uid } from "../../format";
import type { Client, Project, Session, Task } from "../../types";
import { applyProjectPatchFields, normalizeSession, projectWithPatch, taskUpdatePayload } from "../model";
import type { GetState, SetState, State, TaskPatch } from "../types";
import { handleSessionApiError, optimisticRowWrite, persistSessionPatch, rollbackSessionPatch, writeEntity } from "../writes";

/** Daily archive keys off `completedAt`. Completing a project has to stamp it. */
function stampProjectCompletion(
  current: Project | undefined,
  patch: Partial<Omit<Project, "id">>
): Partial<Omit<Project, "id">> {
  if (patch.status === "completed") {
    if (current?.status === "completed" && current.completedAt) return patch;
    return { ...patch, completedAt: patch.completedAt ?? Date.now() };
  }
  if (patch.status && (current?.completedAt || current?.status === "completed")) {
    return { ...patch, completedAt: null };
  }
  return patch;
}

export type EntitiesSlice = Pick<
  State,
  | "setUser"
  | "clearError"
  | "addClient"
  | "updateClient"
  | "deleteClient"
  | "resolveProjectClientLink"
  | "addProject"
  | "updateProject"
  | "deleteProject"
  | "archiveProject"
  | "restoreProject"
  | "addTask"
  | "updateTask"
  | "deleteTask"
  | "archiveTask"
  | "restoreTask"
  | "setTaskStatus"
  | "setSelectedProject"
  | "setSelectedTaskId"
  | "setSelectedUrgency"
>;

export const createEntitiesSlice = (set: SetState, get: GetState): EntitiesSlice => ({
  setUser: (user) => set({ user }),
  clearError: () => set({ error: null }),

  addClient: async (c) => {
    set({ error: null });
    try {
      // Prevent duplicates: normalized name match returns the existing client.
      const existing = findClientByNormalizedName(get().clients, c.name);
      if (existing) return existing;

      const payload = { ...c, name: c.name.trim() };
      const local = { ...payload, id: uid() } as Client;
      const created = await writeEntity<Client>("clients", "create", local.id, { ...payload });
      if (!created) {
        set({ clients: [...get().clients, local] });
        return local;
      }
      // Race-safe: if server/another path returned a name we already hold, reuse it.
      const again = findClientByNormalizedName(get().clients, created.name);
      if (again && again.id !== created.id) return again;
      if (!get().clients.some((x) => x.id === created.id)) {
        set({ clients: [...get().clients, created] });
      }
      return created;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to create client' });
      throw error;
    }
  },

  updateClient: async (id, updates) => {
    const updated = await optimisticRowWrite<Client>(
      "clients",
      id,
      (rows) => rows.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      () => writeEntity<Client>("clients", "update", id, { ...updates }),
      "Failed to update client",
      set,
      get
    );
    if (updated) {
      set({ clients: get().clients.map((c) => (c.id === id ? { ...c, ...updated } : c)) });
    }
    return updated ?? (get().clients.find((c) => c.id === id) as Client);
  },

  deleteClient: async (id) => {
    await optimisticRowWrite<Client>(
      "clients",
      id,
      (rows) => rows.filter((c) => c.id !== id),
      () => writeEntity<Client>("clients", "delete", id, {}),
      "Failed to delete client",
      set,
      get
    );
    // Unlink projects only once the delete is accepted; a refused delete puts
    // the client back and its projects should still point at it.
    set({
      projects: get().projects.map((p) => {
        if (p.clientId !== id) return p;
        const next = { ...p };
        delete (next as { clientId?: string | null }).clientId;
        return next;
      }),
    });
  },

  resolveProjectClientLink: async ({ linkedClientId, clientName }) => {
    const plan = planProjectClientLink({
      linkedClientId,
      clientName,
      clients: get().clients,
    });

    switch (plan.action) {
      case "clear":
        return null;
      case "keep":
      case "assignExisting":
        return plan.clientId;
      case "rename": {
        await get().updateClient(plan.clientId, { name: plan.name });
        return plan.clientId;
      }
      case "create": {
        const created = await get().addClient({ name: plan.name, hourlyRate: 0 });
        return created.id;
      }
    }
  },

  addProject: async (p) => {
    set({ error: null });
    try {
      const stamped =
        p.status === "completed" ? { ...p, completedAt: p.completedAt ?? Date.now() } : p;
      const local = { ...stamped, id: uid() } as Project;
      const created = await writeEntity<Project>("projects", "create", local.id, { ...stamped });
      set({ projects: [...get().projects, created ?? local] });
      return created ?? local;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to create project' });
      throw error;
    }
  },

  updateProject: async (id, patch) => {
    const current = get().projects.find((project) => project.id === id);
    const stamped = stampProjectCompletion(current, patch);
    const updated = await optimisticRowWrite<Project>(
      "projects",
      id,
      (rows) => rows.map((p) => (p.id === id ? projectWithPatch(p, stamped) : p)),
      () => writeEntity<Project>("projects", "update", id, { ...stamped }),
      "Failed to update project",
      set,
      get
    );
    if (!updated) return;
    // Layer the server's fields over the patched row, then re-apply the patch's
    // clears: the response may omit a field the patch removed (null clientId,
    // rates, billed-through, logo), and it must stay removed.
    set({
      projects: get().projects.map((p) =>
        p.id === id ? applyProjectPatchFields({ ...p, ...updated }, stamped) : p
      ),
    });
  },

  deleteProject: async (id) => {
    const cutoff = parseBilledThrough(get().projects.find((project) => project.id === id)?.billedThrough);
    await optimisticRowWrite<Project>(
      "projects",
      id,
      (rows) => rows.filter((p) => p.id !== id),
      () => writeEntity<Project>("projects", "delete", id, {}),
      "Failed to delete project",
      set,
      get
    );
    // The server cascades tasks and unlinks logged time. Mirror that locally
    // so the workspace matches the confirm copy before the next reload.
    if (get().projects.some((project) => project.id === id)) return;
    const removedTaskIds = new Set(
      get().tasks.filter((task) => task.projectId === id).map((task) => task.id)
    );
    const previousSessions = get().sessions;
    const stamped: Session[] = [];
    const unlinked: Session[] = [];
    set({
      tasks: get().tasks.filter((task) => task.projectId !== id),
      sessions: get().sessions.map((session) => {
        const taskGone = !!session.taskId && removedTaskIds.has(session.taskId);
        const projectGone = session.projectId === id;
        if (!taskGone && !projectGone) return session;
        const next = {
          ...session,
          projectId: projectGone ? "" : session.projectId,
          updatedAt: Date.now(),
          unacked: true,
        };
        if (taskGone) {
          next.taskId = "";
          // Confirmed hours, and a timer that was already running on this task,
          // stay classified. Only a draft is still waiting for a task.
          if (normalizeSession(next).state !== "draft") next.isDraft = false;
        }
        // The billed-through cutoff lived on the project. Copy it onto hours
        // that were already closed, or deleting the project puts them back
        // on the invoice.
        if (
          projectGone &&
          cutoff &&
          session.endedAt != null &&
          isTimestampBilled(session.endedAt, cutoff)
        ) {
          next.billedThrough = cutoff;
          stamped.push(next);
        }
        unlinked.push(next);
        return next;
      }),
      selectedProjectId: get().selectedProjectId === id ? null : get().selectedProjectId,
      selectedTaskId:
        get().selectedTaskId && removedTaskIds.has(get().selectedTaskId!)
          ? null
          : get().selectedTaskId,
    });
    for (const session of unlinked) {
      try {
        await persistSessionPatch(session.id, {
          projectId: session.projectId,
          taskId: session.taskId,
          isDraft: session.isDraft,
          ...(session.billedThrough ? { billedThrough: session.billedThrough } : {}),
          updatedAt: session.updatedAt,
        });
      } catch (error) {
        handleSessionApiError(session.id, error, "Failed to unlink logged time", set, get);
      }
    }
    for (const session of stamped) {
      const previous = previousSessions.find((row) => row.id === session.id);
      try {
        await persistSessionPatch(session.id, { billedThrough: cutoff });
      } catch (error) {
        // A refused stamp must not hide the hours. Mark billed can close them
        // again from the invoice. A network failure never reaches here: that
        // write is queued.
        if (previous) {
          rollbackSessionPatch(session.id, { billedThrough: cutoff }, previous, set, get);
        }
        handleSessionApiError(session.id, error, "Failed to keep billed hours closed", set, get);
      }
    }
  },

  archiveProject: async (id) => {
    const now = Date.now();
    await optimisticRowWrite<Project>(
      "projects",
      id,
      (rows) =>
        rows.map((p) => (p.id === id ? { ...p, archived: true, archivedAt: now, status: "archived" } : p)),
      () => writeEntity<Project>("projects", "update", id, { archived: true, archivedAt: now, status: "archived" }),
      "Failed to archive project",
      set,
      get
    );
  },

  restoreProject: async (id) => {
    await optimisticRowWrite<Project>(
      "projects",
      id,
      (rows) =>
        rows.map((p) => {
          if (p.id !== id) return p;
          const nextProj = { ...p, archived: false, status: "active" as const };
          delete nextProj.archivedAt;
          delete nextProj.completedAt;
          return nextProj;
        }),
      () =>
        writeEntity<Project>("projects", "update", id, {
          archived: false,
          archivedAt: null,
          status: "active",
          completedAt: null,
        }),
      "Failed to restore project",
      set,
      get
    );
  },

  addTask: async (t) => {
    set({ error: null });
    try {
      const body = { ...t, status: t.status ?? "todo" };
      const local = { ...body, id: uid(), createdAt: Date.now() } as Task;
      const created = await writeEntity<Task>("tasks", "create", local.id, body);
      set({ tasks: [...get().tasks, created ?? local] });
      return created ?? local;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to create task' });
      throw error;
    }
  },

  updateTask: async (id, patch) => {
    const current = get().tasks.find((t) => t.id === id);
    const payload = taskUpdatePayload(current, patch);
    const updated = await optimisticRowWrite<Task>(
      "tasks",
      id,
      (rows) => rows.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      () => writeEntity<Task>("tasks", "update", id, payload),
      "Failed to update task",
      set,
      get
    );
    if (updated) set({ tasks: get().tasks.map((t) => (t.id === id ? { ...t, ...updated } : t)) });
  },

  deleteTask: async (id) => {
    await optimisticRowWrite<Task>(
      "tasks",
      id,
      (rows) => rows.filter((t) => t.id !== id),
      () => writeEntity<Task>("tasks", "delete", id, {}),
      "Failed to delete task",
      set,
      get
    );
    // Logged time stays; the dangling task link does not. Confirmed rows must
    // keep isDraft false or the client treats a taskless session as a draft.
    if (get().tasks.some((task) => task.id === id)) return;
    const unlinked: Session[] = [];
    set({
      sessions: get().sessions.map((session) => {
        if (session.taskId !== id) return session;
        const next = { ...session, taskId: "", updatedAt: Date.now(), unacked: true };
        if (normalizeSession(next).state !== "draft") next.isDraft = false;
        unlinked.push(next);
        return next;
      }),
      selectedTaskId: get().selectedTaskId === id ? null : get().selectedTaskId,
    });
    for (const session of unlinked) {
      try {
        await persistSessionPatch(session.id, {
          taskId: "",
          isDraft: session.isDraft,
          updatedAt: session.updatedAt,
        });
      } catch (error) {
        handleSessionApiError(session.id, error, "Failed to unlink logged time", set, get);
      }
    }
  },

  archiveTask: async (id) => {
    const now = Date.now();
    const task = get().tasks.find((t) => t.id === id);
    const payload = taskUpdatePayload(task, { archived: true, archivedAt: now });
    await optimisticRowWrite<Task>(
      "tasks",
      id,
      (rows) => rows.map((t) => (t.id === id ? { ...t, archived: true, archivedAt: now } : t)),
      () => writeEntity<Task>("tasks", "update", id, payload),
      "Failed to archive task",
      set,
      get
    );
  },

  restoreTask: async (id) => {
    const task = get().tasks.find((t) => t.id === id);
    const payload = taskUpdatePayload(task, { archived: false, archivedAt: null });
    await optimisticRowWrite<Task>(
      "tasks",
      id,
      (rows) =>
        rows.map((t) => {
          if (t.id !== id) return t;
          const nextTask = { ...t, archived: false };
          delete nextTask.archivedAt;
          return nextTask;
        }),
      () => writeEntity<Task>("tasks", "update", id, payload),
      "Failed to restore task",
      set,
      get
    );
  },

  setTaskStatus: async (id, status) => {
    const task = get().tasks.find((t) => t.id === id);
    const wasAlreadyDone = task?.status === "done";
    // Include the full task payload so the edge function merge never loses the title,
    // even if the DB JSONB is incomplete or stale.
    const patch: TaskPatch = { ...(task ?? {}), status };
    if (status === "done") {
      patch.completedAt = Date.now();
    } else {
      patch.completedAt = null;
    }
    const withStatus = (t: Task, fields: Partial<Task>) => {
      const nextTask = { ...t, ...fields };
      if (status !== "done") delete nextTask.completedAt;
      return nextTask;
    };
    const local: Partial<Task> =
      status === "done" ? { status, completedAt: patch.completedAt ?? undefined } : { status };
    const updated = await optimisticRowWrite<Task>(
      "tasks",
      id,
      (rows) => rows.map((t) => (t.id === id ? withStatus(t, local) : t)),
      () => writeEntity<Task>("tasks", "update", id, patch),
      "Failed to update task status",
      set,
      get
    );
    if (updated) {
      set({ tasks: get().tasks.map((t) => (t.id === id ? withStatus(t, updated) : t)) });
    }
    if (status === "done" && !wasAlreadyDone && get().preferences?.gameModeEnabled) {
      const completed = get().tasks.find((t) => t.id === id) ?? updated ?? task;
      if (completed) {
        void get().awardTaskCompletion(completed);
      }
    }
  },

  setSelectedProject: (id) => set({ selectedProjectId: id }),
  setSelectedTaskId: (id) => set({ selectedTaskId: id }),
  setSelectedUrgency: (u) => set({ selectedUrgency: u }),
});
