import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
};

export function StatBar({
  label,
  value,
  max,
  tone = "primary",
  icon,
  showValue = true,
  unit,
  locale = "en-US",
  className,
  ...props
}: ComponentProps<"div"> & {
  label: string;
  value: number;
  max: number;
  tone?: keyof typeof tones;
  icon?: ReactNode;
  showValue?: boolean;
  /** Appended to the value, for example "kg". */
  unit?: string;
  /** Fixed by default so server and client render the same digits. */
  locale?: string;
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const format = new Intl.NumberFormat(locale);
  const text = `${format.format(value)} / ${format.format(max)}${unit ? ` ${unit}` : ""}`;

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(Math.max(value, 0), Math.max(max, 0))}
      aria-valuetext={text}
      className={cn("grid w-full gap-1", className)}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-1.5 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs">
        {icon && (
          <span aria-hidden className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
        )}
        <span className="truncate text-[0.6875rem] tracking-widest text-foreground uppercase">{label}</span>
        {showValue && (
          <span aria-hidden className="ml-auto shrink-0 text-muted-foreground tabular-nums">
            {text}
          </span>
        )}
      </div>
      <div className="h-[var(--crit-bar,0.5rem)] overflow-hidden rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-muted [transform:skewX(var(--crit-skew,0deg))]">
        <div
          className={cn(
            "h-full [background-image:var(--crit-fill,none)] transition-[width] duration-300 ease-out motion-reduce:transition-none",
            tones[tone],
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
