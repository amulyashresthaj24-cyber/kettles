import { useAnalog } from "@/lib/use-analog";
import { cn } from "@/lib/utils";
import type { Project } from "@/lib/types";
import { projectTint, getProjectColor } from "@/lib/constants";
import { ProjectMark } from "./ProjectMark";

export function ProjectTag({ project, className }: { project: Project; className?: string }) {
  const analog = useAnalog();
  const color = getProjectColor(project.color, analog);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold truncate max-w-[160px]",
        analog && "outline outline-1 outline-border-subtle",
        className,
      )}
      style={{ background: analog ? "var(--surface-mid)" : projectTint(color, 9.4118), color: color }}
    >
      <ProjectMark project={project} size={12} />
      <span className="truncate">{project.name}</span>
    </span>
  );
}
