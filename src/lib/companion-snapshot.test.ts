import { afterEach, describe, expect, it, vi } from "vitest";
import { loadKettlesSnapshot } from "../../extension/shared/api.js";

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
