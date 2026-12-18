import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ActionProgress({
  label,
  value,
  max = 100,
  hint,
  className,
  ...props
}: ComponentProps<"div"> & {
  /** Current action, for example "Repairing engine". */
  label: string;
  value: number;
  max?: number;
  /** Shown below the bar, for example a `KeybindHint` to cancel. */
  hint?: ReactNode;
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(Math.max(value, 0), Math.max(max, 0))}
      aria-valuetext={`${Math.round(percent)}%`}
      className={cn("grid w-full gap-1.5", className)}
      {...props}
    >
      <div className="flex min-w-0 items-baseline justify-between gap-3 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs">
        <span className="truncate text-foreground">{label}…</span>
        <span aria-hidden className="text-muted-foreground tabular-nums">
          {Math.round(percent)}%
        </span>
      </div>
      <div className="h-[calc(var(--crit-bar,0.5rem)*1.25)] overflow-hidden rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-muted [transform:skewX(var(--crit-skew,0deg))]">
        <div
          className="h-full bg-primary [background-image:var(--crit-fill,none)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
      {hint}
    </div>
  );
}
