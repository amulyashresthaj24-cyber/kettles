import { afterEach, describe, expect, it, vi } from "vitest";
import { loadKettlesReminderSnapshot, loadKettlesSnapshot } from "../../extension/shared/api.js";

const settings = {
  accessToken: "token",
  functionsBaseUrl: "https://example.test/functions/v1",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("companion snapshot", () => {
  it("asks only for the open timer and keeps a live row with a leftover end", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        urls.push(String(input));
        const path = String(input);
        if (path.endsWith("/tasks")) {
          return new Response(JSON.stringify({ tasks: [{ id: "task-1", title: "Write", tags: [] }] }));
        }
        if (path.endsWith("/projects")) {
          return new Response(JSON.stringify({ projects: [{ id: "project-1", name: "Site" }] }));
        }
        return new Response(
          JSON.stringify({
            sessions: [
              {
                id: "session-1",
                taskId: "task-1",
                projectId: "project-1",
                state: "running",
                startedAt: 1_700_000_000_000,
                endedAt: 1_700_000_060_000,
                durationSeconds: 0,
              },
            ],
          })
        );
      })
    );

    const snapshot = await loadKettlesSnapshot(settings);

    expect(urls.some((url) => url.endsWith("/sessions?active=true"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/sessions"))).toBe(false);
    expect(snapshot.activeSession?.id).toBe("session-1");
    expect(snapshot.activeTask?.id).toBe("task-1");
    expect(snapshot.activeProject?.id).toBe("project-1");
  });
});

describe("companion reminder snapshot", () => {
  it("asks only for the open timer when nothing is running", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        urls.push(String(input));
        return new Response(JSON.stringify({ sessions: [] }));
      })
    );

    const snapshot = await loadKettlesReminderSnapshot(settings);

    expect(urls).toEqual(["https://example.test/functions/v1/sessions?active=true"]);
    expect(snapshot.activeSession).toBeNull();
    expect(snapshot.activeTask).toBeNull();
    expect(snapshot.activeProject).toBeNull();
  });

  it("asks only for the running timer's task and project", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const path = String(input);
        urls.push(path);
        if (path.endsWith("/sessions?active=true")) {
          return new Response(
            JSON.stringify({
              sessions: [
                {
                  id: "session-1",
                  taskId: "task-1",
                  projectId: "project-1",
                  state: "running",
                  startedAt: 1_700_000_000_000,
                  endedAt: 1_700_000_060_000,
                  durationSeconds: 0,
                },
              ],
            })
          );
        }
        if (path.endsWith("/tasks/task-1")) {
          return new Response(JSON.stringify({ id: "task-1", title: "Write", tags: ["docs"] }));
        }
        if (path.endsWith("/projects/project-1")) {
          return new Response(JSON.stringify({ id: "project-1", name: "Site", tags: ["client"] }));
        }
        return new Response(JSON.stringify({ error: "unexpected" }), { status: 500 });
      })
    );

    const snapshot = await loadKettlesReminderSnapshot(settings);

    expect(urls.some((url) => url.endsWith("/sessions?active=true"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/tasks/task-1"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/projects/project-1"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/tasks"))).toBe(false);
    expect(urls.some((url) => url.endsWith("/projects"))).toBe(false);
    expect(urls.some((url) => url.endsWith("/sessions"))).toBe(false);
    expect(snapshot.activeSession?.id).toBe("session-1");
    expect(snapshot.activeTask?.title).toBe("Write");
    expect(snapshot.activeProject?.name).toBe("Site");
  });

  it("keeps the open timer when its task is already gone", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const path = String(input);
        if (path.endsWith("/sessions?active=true")) {
          return new Response(
            JSON.stringify({
              sessions: [
                {
                  id: "session-1",
                  taskId: "task-missing",
                  projectId: "project-1",
                  state: "paused",
                  startedAt: 1_700_000_000_000,
                  durationSeconds: 30,
                },
              ],
            })
          );
        }
        if (path.endsWith("/tasks/task-missing")) {
          return new Response(JSON.stringify({ error: "Task not found" }), { status: 404 });
        }
        if (path.endsWith("/projects/project-1")) {
          return new Response(JSON.stringify({ id: "project-1", name: "Site" }));
        }
        return new Response(JSON.stringify({ error: "unexpected" }), { status: 500 });
      })
    );

    const snapshot = await loadKettlesReminderSnapshot(settings);

    expect(snapshot.activeSession?.id).toBe("session-1");
    expect(snapshot.activeTask).toBeNull();
    expect(snapshot.activeProject?.id).toBe("project-1");
  });
});
