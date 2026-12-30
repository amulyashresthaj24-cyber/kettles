/** Task tags and companion session tags, ignoring blanks and non-strings. */
export function stringTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
    .map((tag) => tag.trim());
}

/** A shared report tag matches the task or the tags stored on the session. */
export function rowHasReportTag(taskTags: unknown, sessionTags: unknown, tag: string): boolean {
  return stringTags(taskTags).includes(tag) || stringTags(sessionTags).includes(tag);
}
