"use client";

import * as React from "react";
import { panelClass } from "@/components/ui/system";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** What failed, in the user's words: "This chart", "The project workspace". */
  label?: string;
  className?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Contains a render crash to the section that caused it.
 *
 * Without one, a chart choking on odd data took the whole page down to the
 * route's error screen. Wrap self-contained widgets (charts, panels, the pet
 * and agent surfaces) so the rest of the page keeps working, and give the
 * section a way to try again.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary] ${this.props.label ?? "Section"} crashed:`, error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className={panelClass({
          padding: "none",
          className: `flex flex-col items-center justify-center gap-sm px-4 py-6 text-center ${this.props.className ?? ""}`,
        })}
      >
        <p className="text-[13px] font-medium text-text-primary">
          {this.props.label ?? "This section"} couldn&apos;t be shown.
        </p>
        <p className="text-[12px] text-text-muted">The rest of the page still works.</p>
        <button
          type="button"
          onClick={this.reset}
          className="h-7 rounded-control px-2.5 text-[12px] font-medium text-accent transition-colors duration-fast hover:bg-surface-mid focus-ring"
        >
          Try again
        </button>
      </div>
    );
  }
}
