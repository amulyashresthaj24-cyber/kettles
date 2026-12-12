"use client";

import { useAnalog } from "@/lib/use-analog";
import { KettleAnimation } from "./KettleAnimation";
import { useAfter } from "@/lib/use-after";

interface KettleLoaderProps {
  message?: string;
  className?: string;
  /**
   * After this long the loader says it is taking longer than usual, so a wait
   * that never ends is never silent. 0 turns the hint off.
   */
  slowAfterMs?: number;
  /** Offered next to the slow hint. Leave out where retrying is not safe. */
  onRetry?: () => void;
}

export function KettleLoader({ message, className = "", slowAfterMs = 10_000, onRetry }: KettleLoaderProps) {
  const analog = useAnalog();
  const slow = useAfter(slowAfterMs, slowAfterMs > 0);

  return (
    <div className={`flex flex-col items-center justify-center gap-5 ${className}`}>
      {analog ? (
        <svg aria-hidden="true" width="72" height="72" viewBox="0 0 24 24"
          shapeRendering="crispEdges" className="text-[var(--lcd-ink)] [image-rendering:pixelated]" fill="currentColor">
          <path fillRule="evenodd" d="M8 10h2V8h6v2h2v3h2v2h1v5h-2v2H7v-2H5v-5H3v-2H2v-2h3v2h3z M10 12h6v-2h-6z" />
          <g className="lcd-steam">
            <path d="M4 8h3v2H4z" /><path d="M3 5h3v2H3z" /><path d="M5 2h3v2H5z" />
          </g>
        </svg>
      ) : <KettleAnimation size={80} />}

      <p
        className="font-sans text-[13px]"
        style={{ color: "var(--text-muted)" }}
        role="status"
        aria-live="polite"
      >
        <span className="sr-only">Loading...</span>
        {message && <span aria-hidden="true">{message}</span>}
      </p>

      {slow && (
        <div className="flex flex-col items-center gap-sm text-center">
          <p className="text-[12px] text-text-faint">This is taking longer than usual.</p>
          {onRetry && (
            // A plain button, not ui/button: this loader sits on pages that
            // otherwise ship almost nothing, and Button brings the icon set.
            <button
              type="button"
              onClick={onRetry}
              className="h-7 rounded-control px-2.5 text-[12px] font-medium text-text-muted transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary focus-ring"
            >
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
