/** Shareable report links. */

import { api } from "../../supabase";
import { getSyncEngine } from "../../sync-engine";
import type { GetState, SetState, State } from "../types";

export type SharesSlice = Pick<
  State,
  | "loadReportShares"
  | "createReportShare"
  | "updateReportShare"
  | "revokeReportShare"
  | "rotateReportShareToken"
  | "deleteReportShare"
>;

export const createSharesSlice = (set: SetState, get: GetState): SharesSlice => ({
  loadReportShares: async () => {
    try {
      const { shares } = await api.reportShares.list();
      set({ reportShares: shares || [], reportSharesLoaded: true });
    } catch (error) {
      console.error("Failed to load report shares:", error);
      set({ reportSharesLoaded: true });
      throw error;
    }
  },

  createReportShare: async (input) => {
    // Share links read from Supabase — flush any queued local edits first.
    try {
      await getSyncEngine().flush();
    } catch (error) {
      console.warn("Sync flush before createReportShare failed:", error);
    }
    const created = await api.reportShares.create(input);
    const { token: _token, url: _url, ...share } = created;
    set({ reportShares: [share, ...get().reportShares.filter((s) => s.id !== share.id)] });
    return created;
  },

  updateReportShare: async (id, input) => {
    const updated = await api.reportShares.update(id, input);
    set({
      reportShares: get().reportShares.map((s) => (s.id === id ? updated : s)),
    });
    return updated;
  },

  revokeReportShare: async (id) => {
    const updated = await api.reportShares.revoke(id);
    set({
      reportShares: get().reportShares.map((s) => (s.id === id ? updated : s)),
    });
    return updated;
  },

  rotateReportShareToken: async (id) => {
    const rotated = await api.reportShares.rotateToken(id);
    const { token: _token, url: _url, ...share } = rotated;
    set({
      reportShares: get().reportShares.map((s) => (s.id === id ? share : s)),
    });
    return rotated;
  },

  deleteReportShare: async (id) => {
    await api.reportShares.delete(id);
    set({ reportShares: get().reportShares.filter((s) => s.id !== id) });
  },
});
