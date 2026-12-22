import { cn } from "@/lib/utils";
import { renderKeys } from "@/lib/shortcuts";

/** Shortcut hint. Pass the same `keys` shape `lib/shortcuts.ts` uses. */
export function Kbd({ keys, className }: { keys: string[]; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-0.5", className)}>
      {renderKeys(keys).map((key, i) =>
        key === "then" ? (
          <span key={i} className="px-0.5 text-[11px] text-text-faint">
            then
          </span>
        ) : (
          <kbd
            key={i}
            className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-border bg-surface px-1 font-sans text-[11px] font-medium leading-none text-text-muted"
          >
            {key}
          </kbd>
        )
      )}
    </span>
  );
}
