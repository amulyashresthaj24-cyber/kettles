"use client";

import { useEffect, useRef } from "react";
import { useApp } from "@/lib/store-supabase";
import { isDesktop } from "@/lib/desktop";
import { petSignal } from "@/lib/pet";
import { remindersDueBetween } from "@/lib/reminders";
import { useNotification } from "@/components/ui/notification";

/**
 * ReminderAgent — fires the scheduled reminders managed on /reminders.
 *
 * Runs on every surface: on desktop the reminder is delivered through the pet
 * mascot (speech bubble + native notification); on the web it falls back to a
 * browser notification plus an in-app toast. Renders nothing.
 *
 * Interval-based break reminders stay in DesktopShell — they are coupled to
 * the live focus session loop there.
 */
export function ReminderAgent() {
  const { notify } = useNotification();
  const lastCheckedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    const fire = (text: string) => {
      if (isDesktop()) {
        petSignal({
          event: "hover",
          quote: text,
          quoteKind: "reminder",
          notify: { title: "Reminder", body: text },
        });
      } else {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Reminder", { body: text });
        }
        notify({ title: "Reminder", description: text, tone: "info" });
      }
    };

    const check = () => {
      const now = Date.now();
      const from = lastCheckedAtRef.current;
      lastCheckedAtRef.current = now;

      const prefs = useApp.getState().preferences;
      if (!prefs?.petCustomRemindersEnabled) return;
      const reminders = prefs.petCustomReminders;
      if (!reminders || reminders.length === 0) return;

      for (const rem of remindersDueBetween(reminders, from, now)) {
        fire(rem.text);
      }
    };

    check();
    const intervalId = window.setInterval(check, 5000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, [notify]);

  return null;
}
