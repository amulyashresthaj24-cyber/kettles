import { cn } from "@/lib/utils";

interface PageToolbarProps {
  left?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

export function PageToolbar({
  left,
  right,
  className,
}: PageToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center sm:justify-between",
        className
      )}
      style={{ gap: "var(--toolbar-gap)" }}
    >
      {left && <div className="flex flex-wrap items-center" style={{ gap: "var(--component-gap)" }}>
        {left}
      </div>}
      {right && <div className="flex flex-wrap items-center sm:ml-auto" style={{ gap: "var(--component-gap)" }}>
        {right}
      </div>}
    </div>
  );
}
