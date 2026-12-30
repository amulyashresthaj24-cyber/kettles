export const COMPANION_TIMELINE_VERSION: 2;

export function companionSessionState(session: CompanionSession | null | undefined): string;
export function companionIsActiveSession(session: CompanionSession | null | undefined): boolean;
export function companionIdlePending(session: CompanionSession | null | undefined): boolean;
export function companionIsClassified(session: CompanionSession | null | undefined): boolean;
export function companionElapsedSeconds(session: CompanionSession | null | undefined, now?: number): number;
export function companionCanStart(projectId: string | null | undefined): boolean;
export function companionProjectBlocksStart(
  project: { archived?: boolean; status?: string } | null | undefined
): boolean;
export function companionCanResume(session: CompanionSession | null | undefined): boolean;
export function companionCanEnd(session: CompanionSession | null | undefined): boolean;
export function companionPausePatch(session: CompanionSession, now?: number): Record<string, unknown>;
export function companionResumePatch(session: CompanionSession, now?: number): Record<string, unknown>;
export function companionEndPatch(session: CompanionSession, now?: number): Record<string, unknown>;
export function companionStartPayload(input: {
  projectId: string;
  billable?: boolean;
  selectedTags?: string[];
  now?: number;
}): Record<string, unknown>;

export interface CompanionSession {
  state?: string;
  paused?: boolean;
  endedAt?: number | string | null;
  startedAt?: number | string | null;
  resumedAt?: number | string | null;
  frozenAt?: number | string | null;
  durationSeconds?: number;
  taskId?: string;
  isDraft?: boolean;
  pendingIdleRecovery?: { status?: string };
}
