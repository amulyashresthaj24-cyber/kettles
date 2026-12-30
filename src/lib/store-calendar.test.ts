/**
 * Google Calendar overlay store actions. The connect callback and the
 * calendar grid both trust these results, so a swallowed failure must not
 * look like a successful link or leave a stale event window on screen.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { completeConnect, listEvents, memoryStorage } = vi.hoisted(() => {
  const map = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: memoryStorage,
    writable: true,
    configurable: true,
  });

  return {
    completeConnect: vi.fn(),
    listEvents: vi.fn(),
    memoryStorage,
  };
});

vi.mock("./desktop", () => ({
  isOnline: () => true,
  onConnectionChange: () => () => {},
  isDesktop: () => false,
  invoke: async () => undefined,
  listen: async () => () => {},
  notify: async () => undefined,
  setTrayTitle: async () => undefined,
}));

vi.mock("./supabase", () => ({
  GoogleCalendarReconnectError: class GoogleCalendarReconnectError extends Error {},
  isNetworkError: () => false,
  getAppOrigin: () => "http://localhost:3000",
  api: {
    googleCalendar: {
      completeConnect: (...args: unknown[]) => completeConnect(...args),
      listEvents: (...args: unknown[]) => listEvents(...args),
    },
    profile: {
      get: async () => null,
      upsert: async () => ({}),
    },
  },
}));

import { useApp } from "./store-supabase";

describe("Google Calendar store", () => {
  beforeEach(() => {
    memoryStorage.clear();
    completeConnect.mockReset();
    listEvents.mockReset();
    useApp.setState({
      googleCalendar: { connected: true, selectedCalendarIds: ["primary"] },
      googleCalendarLoaded: true,
      googleEvents: [
        {
          id: "evt-1",
          calendarId: "primary",
          title: "Standup",
          startsAt: 1,
          endsAt: 2,
          allDay: false,
        },
      ],
      googleEventsRange: { start: 0, end: 10 },
      googleEventsLoading: false,
      googleCalendarError: undefined,
    });
  });

  it("returns false when the OAuth exchange fails", async () => {
    completeConnect.mockRejectedValue(new Error("invalid_grant"));
    await expect(useApp.getState().completeGoogleCalendarConnect("code", "state")).resolves.toBe(false);
    expect(useApp.getState().googleCalendarError).toBe("failed");
    expect(useApp.getState().googleCalendar?.connected).toBe(true);
  });

  it("returns true only after the server reports a live connection", async () => {
    completeConnect.mockResolvedValue({ connected: true, selectedCalendarIds: ["primary"] });
    await expect(useApp.getState().completeGoogleCalendarConnect("code", "state")).resolves.toBe(true);
    expect(useApp.getState().googleCalendarError).toBeUndefined();
  });

  it("clears a stale event window when a refresh fails", async () => {
    listEvents.mockRejectedValue(new Error("503"));
    await useApp.getState().loadGoogleEvents(20, 40);
    expect(useApp.getState().googleEvents).toEqual([]);
    expect(useApp.getState().googleEventsRange).toBeUndefined();
    expect(useApp.getState().googleCalendarError).toBe("failed");
    expect(useApp.getState().googleEventsLoading).toBe(false);
  });
});
