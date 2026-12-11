"use client";

import { useState } from "react";
import { useApp } from "@/lib/store-supabase";
import { useAfter } from "@/lib/use-after";
import { Button } from "./ui/button";
import { Warning } from "./ui/icon";

/** How long a first load may run before the page says so. */
const SLOW_LOAD_MS = 8000;

/**
 * What a page shows until the first workspace load lands.
 *
 * Renders `children` (the page's skeleton) while loading. A load that runs
 * long gets a quiet notice with a retry; a load that failed gets an error and
 * a retry instead of a skeleton that never resolves. Pages used to gate on
 * `initialLoadComplete` alone, so a failed first load meant skeletons forever.
 */
export function WorkspaceLoading({ children }: { children: React.ReactNode }) {
  const loadError = useApp((s) => s.initialLoadError);
  const loading = useApp((s) => s.isLoading);
  const slow = useAfter(SLOW_LOAD_MS, !loadError);
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    try {
      await useApp.getState().loadAll();
    } finally {
      setRetrying(false);
    }
  };

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex min-h-[200px] flex-col items-center justify-center gap-md rounded-lg px-6 py-10 text-center"
        style={{ background: "var(--surface-raised)", border: "1px solid var(--border-subtle)" }}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-error-subtle text-error">
          <Warning size={18} aria-hidden />
        </span>
        <div className="flex flex-col gap-xs">
          <p className="text-[15px] font-semibold text-text-primary">Couldn&apos;t load your workspace</p>
          <p className="max-w-[380px] text-[13px] text-text-muted">
            Check your connection. It will load on its own once you&apos;re back online.
          </p>
        </div>
        <Button size="sm" variant="secondary" loading={retrying || loading} onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-md">
      {slow && (
        <div
          role="status"
          className="flex items-center justify-between gap-md rounded-lg px-4 py-3 text-[13px] text-text-muted"
          style={{ background: "var(--surface-raised)", border: "1px solid var(--border-subtle)" }}
        >
          <span>Loading is taking longer than usual.</span>
          <Button size="xs" variant="ghost" loading={retrying} onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {children}
    </div>
  );
}
