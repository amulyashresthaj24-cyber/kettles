import type { PetCustomReminder } from "./types";

/** Same text at the same clock time is one reminder, even across an edit. */
export function reminderAlreadyExists(
  reminders: PetCustomReminder[],
  time: string,
  text: string,
  exceptId?: string
): boolean {
  const trimmed = text.trim();
  return reminders.some(
    (reminder) => reminder.id !== exceptId && reminder.time === time && reminder.text === trimmed
  );
}

function reminderAppliesOn(reminder: PetCustomReminder, day: number): boolean {
  return reminder.active && (!reminder.days || reminder.days.length === 0 || reminder.days.includes(day));
}

function occurrenceOn(day: Date, time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0).getTime();
}

/**
 * Reminders whose local clock time falls in `(fromMs, toMs]`.
 *
 * A hidden tab can skip the target minute entirely. Catching up across the
 * gap fires the reminder once when the window is visible again, without
 * replaying times from before the agent started watching.
 */
export function remindersDueBetween(
  reminders: PetCustomReminder[],
  fromMs: number,
  toMs: number
): PetCustomReminder[] {
  if (!(toMs > fromMs)) return [];
  const due: PetCustomReminder[] = [];
  const cursor = new Date(fromMs);
  cursor.setHours(0, 0, 0, 0);
  const lastDay = new Date(toMs);
  lastDay.setHours(0, 0, 0, 0);

  for (let day = cursor.getTime(); day <= lastDay.getTime(); ) {
    const date = new Date(day);
    for (const reminder of reminders) {
      if (!reminderAppliesOn(reminder, date.getDay())) continue;
      const at = occurrenceOn(date, reminder.time);
      if (at != null && at > fromMs && at <= toMs) due.push(reminder);
    }
    date.setDate(date.getDate() + 1);
    day = date.getTime();
  }
  return due;
}
