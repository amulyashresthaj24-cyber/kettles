"use client";

import React, { createContext, useCallback, useContext, useMemo, useState, useEffect, useRef } from "react";
import { CheckCircle, Info, Warning, X, XCircle } from "./icon";
import { cn } from "@/lib/utils";
import {
  TOAST_EXIT_MS,
  TOAST_VISIBLE_LIMIT,
  toastDurationMs,
  toastIsUrgent,
  type ToastTone,
} from "@/lib/toast";

type NotificationTone = ToastTone;

interface NotificationAction {
  label: string;
  onClick: () => void;
}

interface Notification {
  id: string;
  title: string;
  description?: string;
  tone: NotificationTone;
  action?: NotificationAction;
  durationMs?: number;
}

interface NotificationContextValue {
  notify: (notification: Omit<Notification, "id"> & { durationMs?: number }) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const toneIcon = {
  info: Info,
  success: CheckCircle,
  warning: Warning,
  error: XCircle,
};

const toneWell: Record<NotificationTone, string> = {
  info: "bg-info-subtle text-info",
  success: "bg-success-subtle text-success",
  warning: "bg-warning-subtle text-warning",
  error: "bg-error-subtle text-error",
};

// A helper pauseable timer class to handle pausing and resuming toast auto-dismiss
class PauseableTimer {
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private startTime: number = 0;
  private remaining: number;
  private callback: () => void;

  constructor(callback: () => void, delay: number) {
    this.callback = callback;
    this.remaining = delay;
    this.resume();
  }

  pause() {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
      this.remaining -= Date.now() - this.startTime;
    }
  }

  resume() {
    if (!this.timerId && this.remaining > 0) {
      this.startTime = Date.now();
      this.timerId = setTimeout(this.callback, this.remaining);
    }
  }

  clear() {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.remaining = 0;
  }
}

function ToastItem({
  notification,
  onDismiss,
}: {
  notification: Notification;
  onDismiss: (id: string) => void;
}) {
  const [isExiting, setIsExiting] = useState(false);
  const timerRef = useRef<PauseableTimer | null>(null);
  const durationMs = toastDurationMs({
    durationMs: notification.durationMs,
    tone: notification.tone,
    hasAction: Boolean(notification.action),
  });
  const urgent = toastIsUrgent(notification.tone);

  const triggerDismiss = useCallback(() => {
    if (timerRef.current) {
      timerRef.current.clear();
    }
    setIsExiting(true);
  }, []);

  useEffect(() => {
    if (isExiting) {
      const exitTimeout = window.setTimeout(() => {
        onDismiss(notification.id);
      }, TOAST_EXIT_MS);
      return () => window.clearTimeout(exitTimeout);
    }
  }, [isExiting, onDismiss, notification.id]);

  useEffect(() => {
    timerRef.current = new PauseableTimer(triggerDismiss, durationMs);
    return () => {
      if (timerRef.current) {
        timerRef.current.clear();
      }
    };
  }, [triggerDismiss, durationMs]);

  const pauseTimer = () => {
    timerRef.current?.pause();
  };

  const resumeTimer = () => {
    timerRef.current?.resume();
  };

  const Icon = toneIcon[notification.tone];

  return (
    <div
      role={urgent ? "alert" : "status"}
      aria-live={urgent ? "assertive" : "polite"}
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      onFocusCapture={pauseTimer}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          resumeTimer();
        }
      }}
      className={cn(
        "toast-item pointer-events-auto rounded-lg border border-border-subtle bg-surface-raised p-md shadow-elevation-4",
        isExiting ? "animate-slide-out-right" : "animate-slide-in-right"
      )}
    >
      <div className="flex items-start gap-sm">
        <div
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control",
            toneWell[notification.tone]
          )}
        >
          <Icon size={16} weight="fill" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[13px] font-medium leading-snug text-text-primary">{notification.title}</p>
          {notification.description && (
            <p className="mt-0.5 text-[12px] leading-snug text-text-muted">{notification.description}</p>
          )}
          {notification.action && (
            <button
              type="button"
              onClick={() => {
                notification.action?.onClick();
                triggerDismiss();
              }}
              className="mt-1.5 inline-flex h-7 items-center rounded-control px-2 text-[12px] font-medium text-accent transition-colors duration-fast hover:bg-accent-dim hover:text-accent-hover focus-ring"
            >
              {notification.action.label}
            </button>
          )}
        </div>
        <button
          type="button"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring"
          onClick={triggerDismiss}
          aria-label="Dismiss notification"
        >
          <X size={14} aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const dismiss = useCallback((id: string) => {
    setNotifications((items) => items.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (notification: Omit<Notification, "id"> & { durationMs?: number }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setNotifications((items) => [{ ...notification, id }, ...items].slice(0, TOAST_VISIBLE_LIMIT));
    },
    []
  );

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed right-3 top-[4.75rem] z-toast flex w-[360px] max-w-[calc(100vw-24px)] flex-col gap-sm md:bottom-6 md:right-6 md:top-auto md:flex-col-reverse"
      >
        {notifications.map((notification) => (
          <ToastItem
            key={notification.id}
            notification={notification}
            onDismiss={dismiss}
          />
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotification must be used within NotificationProvider");
  return context;
}
