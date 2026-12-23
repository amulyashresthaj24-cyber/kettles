"use client";

import type { ReactNode } from "react";
import { Still, type StillName } from "@/components/lcd/parts";
import { useAnalog } from "@/lib/use-analog";

type Spot = StillName | "offline";

export function AnalogSpot({ kind, children }: { kind: Spot; children?: ReactNode }) {
  const analog = useAnalog();
  if (!analog) return <>{children}</>;
  if (kind !== "offline") return <Still name={kind} />;
  // Sits inside the sync badge, so it is an icon and not a still life.
  return (
    <span aria-hidden="true" className="block h-6 w-6 shrink-0 bg-[var(--lcd-ink)]"
      style={{ mask: "url(/images/analog/offline.svg) center / contain no-repeat", imageRendering: "pixelated" }} />
  );
}
