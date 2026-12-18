import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Presentational: drive `remaining` from your game loop or a timer. */
export function CooldownIndicator({
  label,
  remaining,
  duration,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  /** Ability name, announced with its state. */
  label: string;
  /** Seconds left. `0` means ready. */
  remaining: number;
  /** Full cooldown in seconds. */
  duration: number;
}) {
  const active = remaining > 0;
  const left = duration > 0 ? Math.min(1, remaining / duration) : 0;

  return (
    <div
      role="img"
      aria-label={active ? `${label}, ready in ${Math.ceil(remaining)} seconds` : `${label}, ready`}
      data-state={active ? "cooldown" : "ready"}
      className={cn(
        "relative flex size-14 items-center justify-center overflow-hidden rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] bg-muted [&_svg]:size-6",
        active ? "border-border text-muted-foreground" : "border-primary text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      {active && (
        <>
          <span
            aria-hidden
            className="absolute inset-0 bg-background/70"
            style={{
              maskImage: `conic-gradient(transparent ${(1 - left) * 360}deg, black 0deg)`,
            }}
          />
          <span
            aria-hidden
            className="absolute font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-base font-semibold text-foreground tabular-nums"
          >
            {remaining < 10 ? remaining.toFixed(1) : Math.ceil(remaining)}
          </span>
        </>
      )}
    </div>
  );
}
