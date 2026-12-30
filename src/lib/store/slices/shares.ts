/** Shareable report links. */

import { api } from "../../supabase";
import { getSyncEngine } from "../../sync-engine";
import { settleWrites } from "../writes";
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

async function settleShareWrites(retry: "creating" | "replacing") {
  // Share links read live from Supabase. Wait for in-flight writes, then
  // refuse if anything is still queued — otherwise the client can open a
  // report that is missing hours the owner just logged.
  const engine = getSyncEngine();
  try {
    await engine.flush();
  } catch (error) {
    console.warn("Sync flush before share write failed:", error);
  }
  await Promise.all([
    settleWrites("clients"),
    settleWrites("projects"),
    settleWrites("tasks"),
    settleWrites("sessions"),
  ]);
  try {
    await engine.flush();
  } catch (error) {
    console.warn("Sync flush after settled writes failed:", error);
  }
  if (engine.getPendingCount() > 0 || engine.getDeadLetters().length > 0) {
    throw new Error(`Some recent edits have not reached the server yet. Try ${retry} the link again.`);
  }
}

export const createSharesSlice = (set: SetState, get: GetState): SharesSlice => ({
  loadReportShares: async () => {
    try {
      const { shares } = await api.reportShares.list();
      set({ reportShares: shares || [], reportSharesLoaded: true, reportSharesLoadFailed: false });
    } catch (error) {
      console.error("Failed to load report shares:", error);
      set({ reportSharesLoaded: true, reportSharesLoadFailed: true });
      throw error;
    }
  },

  createReportShare: async (input) => {
    await settleShareWrites("creating");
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
    await settleShareWrites("replacing");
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
