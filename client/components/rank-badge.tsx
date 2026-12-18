import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function RankBadge({
  label,
  level,
  className,
  ...props
}: ComponentProps<"span"> & { label: string; level?: number }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-stretch overflow-hidden rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs uppercase",
        className,
      )}
      {...props}
    >
      {level !== undefined && (
        <span className="flex items-center bg-primary px-1.5 font-semibold text-primary-foreground tabular-nums">
          <span className="sr-only">Level </span>
          {level}
        </span>
      )}
      <span className="flex items-center px-2 tracking-wide text-foreground">
        {label}
      </span>
    </span>
  );
}
