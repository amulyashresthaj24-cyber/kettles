/**
 * Draft-session housekeeping.
 *
 * Banked drafts (`state: "draft"`) are unclassified time. They stay off
 * reports until the user confirms them, and they expire after seven days so
 * the drafts page does not become a second archive.
 */

import { normalizeSession } from "./store/model";
import type { Session } from "./types";

export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** When this draft was last parked. Prefer freeze/end over start. */
export function draftReferenceTime(session: Session): number {
  return session.frozenAt ?? session.endedAt ?? session.startedAt;
}

export function draftExpiresAt(session: Session): number {
  return draftReferenceTime(session) + DRAFT_TTL_MS;
}

/** Only banked drafts expire. A live unclassified timer is still in progress. */
export function isExpiredDraft(session: Session, now: number): boolean {
  if (normalizeSession(session).state !== "draft") return false;
  return now - draftReferenceTime(session) >= DRAFT_TTL_MS;
}

export function isAgentTrackingEnabled(
  preferences?: { agentTrackingEnabled?: boolean } | null
): boolean {
  return preferences?.agentTrackingEnabled !== false;
}
