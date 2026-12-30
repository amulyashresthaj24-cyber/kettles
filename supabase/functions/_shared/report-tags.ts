/** Task tags and companion session tags, ignoring blanks and non-strings. */
export function stringTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
    .map((tag) => tag.trim());
}

function tagsInclude(tags: string[], tag: string): boolean {
  const needle = tag.trim().toLowerCase();
  if (!needle) return false;
  return tags.some((item) => item.toLowerCase() === needle);
}

/** A shared report tag matches the task or the tags stored on the session. */
export function rowHasReportTag(taskTags: unknown, sessionTags: unknown, tag: string): boolean {
  return tagsInclude(stringTags(taskTags), tag) || tagsInclude(stringTags(sessionTags), tag);
}
