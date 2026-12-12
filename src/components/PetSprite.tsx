"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useAnalog } from "@/lib/use-analog";
import { inkSheet } from "../../public/pet/ink-sheet";

type Props = { sheet: string; className?: string; style?: CSSProperties };

export function PetSprite({ sheet, className = "", style }: Props) {
  const analog = useAnalog();
  const [mask, setMask] = useState<{ source: string; url: string }>();
  useEffect(() => {
    if (!analog) return;
    let active = true;
    inkSheet(sheet).then((url) => {
      if (active) setMask({ source: sheet, url });
    }).catch(() => { /* The original silhouette remains visible. */ });
    return () => { active = false; };
  }, [sheet, analog]);

  const source = `url("${sheet}")`;
  return (
    <div
      aria-hidden
      data-cat={sheet.endsWith("/analog-cat.png") ? "" : undefined}
      className={`lcd-pet-sprite relative ${className}`}
      style={{
        ...style,
        backgroundImage: source,
        maskSize: style?.backgroundSize,
        maskPosition: style?.backgroundPosition,
        "--pet-sheet": source,
        "--pet-ink-sheet": mask?.source === sheet ? `url("${mask.url}")` : source,
      } as CSSProperties}
    />
  );
}
