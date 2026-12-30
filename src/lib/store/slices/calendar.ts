/** Google Calendar overlay: connection status and the events cache. */

import { GoogleCalendarReconnectError, api, getAppOrigin } from "../../supabase";
import type { GetState, SetState, State } from "../types";

/** Debounce window for preference writes (ms). */
/**
 * Where Google sends the user back after consent. Must appear verbatim in the
 * edge function's GOOGLE_OAUTH_REDIRECT_URIS allowlist *and* in the Google
 * Cloud console's authorised redirect URIs — Google compares it byte for byte.
 *
 * getAppOrigin() rather than window.location.origin: the Tauri desktop build
 * runs on a tauri.localhost origin that Google will not accept as a redirect
 * target, and getAppOrigin already resolves that to the public site URL for
 * exactly this reason (see src/lib/supabase.ts).
 */
function googleCalendarRedirectUri(): string {
  return `${getAppOrigin()}/settings/google-calendar/callback`;
}

export type CalendarSlice = Pick<
  State,
  | "loadGoogleCalendarStatus"
  | "loadGoogleEvents"
  | "connectGoogleCalendar"
  | "completeGoogleCalendarConnect"
  | "setGoogleCalendars"
  | "disconnectGoogleCalendar"
>;

export const createCalendarSlice = (set: SetState, get: GetState): CalendarSlice => ({
  loadGoogleCalendarStatus: async () => {
    try {
      const connection = await api.googleCalendar.status();
      // Revoked at Google still returns a status row — surface reconnect, not silence.
      if (connection.revokedAt) {
        set({
          googleCalendar: connection,
          googleCalendarLoaded: true,
          googleCalendarError: "reconnect_required",
          googleEvents: [],
          googleEventsRange: undefined,
        });
      } else {
        set({
          googleCalendar: connection,
          googleCalendarLoaded: true,
          googleCalendarError: undefined,
        });
      }
    } catch (error) {
      console.error("Failed to load Google Calendar status:", error);
      // Always flip loaded so settings/calendar stop spinning on a dead endpoint.
      if (error instanceof GoogleCalendarReconnectError) {
        set({
          googleCalendarLoaded: true,
          googleCalendarError: "reconnect_required",
          googleEvents: [],
          googleEventsRange: undefined,
        });
      } else {
        set({
          googleCalendarLoaded: true,
          googleCalendarError: "failed",
        });
      }
    }
  },

  loadGoogleEvents: async (startMs, endMs) => {
    const connection = get().googleCalendar;
    // Calendar page mounts either way — never hit the API when not connected.
    if (!connection?.connected) return;

    const range = get().googleEventsRange;
    // View changes re-render often; only fetch when the requested window is new
    // or extends past what we already hold.
    if (range && range.start <= startMs && range.end >= endMs) return;

    set({ googleEventsLoading: true });
    try {
      const { events } = await api.googleCalendar.listEvents(startMs, endMs);
      set({
        googleEvents: events ?? [],
        googleEventsRange: { start: startMs, end: endMs },
        googleEventsLoading: false,
        googleCalendarError: undefined,
      });
    } catch (error) {
      console.error("Failed to load Google Calendar events:", error);
      if (error instanceof GoogleCalendarReconnectError) {
        set({
          googleEvents: [],
          googleEventsRange: undefined,
          googleEventsLoading: false,
          googleCalendarError: "reconnect_required",
        });
      } else {
        // Keep the last successful window off the grid. A failed refresh used
        // to leave yesterday's events on screen with no error banner.
        set({
          googleEvents: [],
          googleEventsRange: undefined,
          googleEventsLoading: false,
          googleCalendarError: "failed",
        });
      }
    }
  },

  connectGoogleCalendar: async () => {
    try {
      const { url } = await api.googleCalendar.authUrl(googleCalendarRedirectUri());
      return url;
    } catch (error) {
      console.error("Failed to get Google Calendar auth URL:", error);
      set({ googleCalendarError: "failed" });
      // Empty string: caller must not redirect; outage must not throw into the app shell.
      return "";
    }
  },

  completeGoogleCalendarConnect: async (code, state) => {
    try {
      const connection = await api.googleCalendar.completeConnect(
        code,
        state,
        googleCalendarRedirectUri()
      );
      set({
        googleCalendar: connection,
        googleCalendarLoaded: true,
        googleCalendarError: undefined,
        // Fresh link — any pre-connect event cache is meaningless.
        googleEvents: [],
        googleEventsRange: undefined,
      });
      return connection.connected === true;
    } catch (error) {
      console.error("Failed to complete Google Calendar connect:", error);
      if (error instanceof GoogleCalendarReconnectError) {
        set({ googleCalendarError: "reconnect_required" });
      } else {
        set({ googleCalendarError: "failed" });
      }
      return false;
    }
  },

  setGoogleCalendars: async (ids) => {
    try {
      const connection = await api.googleCalendar.setSelectedCalendars(ids);
      set({
        googleCalendar: connection,
        googleCalendarError: undefined,
        // Selection changed — cached events may be from calendars no longer selected.
        googleEvents: [],
        googleEventsRange: undefined,
      });
    } catch (error) {
      console.error("Failed to update Google Calendar selection:", error);
      if (error instanceof GoogleCalendarReconnectError) {
        set({
          googleCalendarError: "reconnect_required",
          googleEvents: [],
          googleEventsRange: undefined,
        });
      } else {
        set({ googleCalendarError: "failed" });
      }
    }
  },

  disconnectGoogleCalendar: async () => {
    try {
      await api.googleCalendar.disconnect();
      set({
        googleCalendar: { connected: false, selectedCalendarIds: [] },
        googleCalendarLoaded: true,
        googleEvents: [],
        googleEventsRange: undefined,
        googleEventsLoading: false,
        googleCalendarError: undefined,
      });
    } catch (error) {
      console.error("Failed to disconnect Google Calendar:", error);
      // Still clear local state — the user asked to disconnect; a flaky DELETE
      // must not leave the UI looking connected.
      set({
        googleCalendar: { connected: false, selectedCalendarIds: [] },
        googleEvents: [],
        googleEventsRange: undefined,
        googleEventsLoading: false,
        googleCalendarError: "failed",
      });
    }
  },
});
