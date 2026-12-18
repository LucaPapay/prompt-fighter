import type { ComponentProps } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type QuestObjective = {
  id: string;
  label: string;
  /** Counted objectives show `current / target` and complete at the target. */
  current?: number;
  target?: number;
  done?: boolean;
};

export function QuestTracker({
  title,
  objectives,
  className,
  ...props
}: ComponentProps<"section"> & { title: string; objectives: QuestObjective[] }) {
  return (
    <section
      aria-label={title}
      className={cn(
        "grid w-72 max-w-full gap-2 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card p-3 text-card-foreground",
        className,
      )}
      {...props}
    >
      <h3 className="font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs font-semibold tracking-wide text-primary uppercase">
        {title}
      </h3>
      <ul className="grid gap-1.5">
        {objectives.map(({ id, label, current, target, done }) => {
          const counted = current !== undefined && target !== undefined;
          const complete = done ?? (counted && current >= target);
          return (
            <li key={id} className="flex items-start gap-2 text-sm">
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)]",
                  complete ? "border-success bg-success text-background" : "border-border bg-muted",
                )}
              >
                {complete && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className={cn("min-w-0 flex-1", complete && "text-muted-foreground line-through")}>
                {complete && <span className="sr-only">Completed: </span>}
                {label}
              </span>
              {counted && (
                <span className="shrink-0 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs text-muted-foreground tabular-nums">
                  {Math.min(current, target)} / {target}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
