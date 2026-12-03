"use client";

import type { ReactNode } from "react";
import { useAnalog } from "@/lib/use-analog";

type Spot = "tasks" | "sessions" | "projects" | "report" | "missing" | "offline";

export function AnalogSpot({ kind, children }: { kind: Spot; children?: ReactNode }) {
  const analog = useAnalog();
  if (!analog) return <>{children}</>;
  return (
    <span aria-hidden="true" className="mx-auto block h-24 w-24 shrink-0 bg-[var(--lcd-ink)]"
      style={{ mask: `url(/images/analog/${kind}.svg) center / contain no-repeat`, imageRendering: "pixelated" }} />
  );
}
