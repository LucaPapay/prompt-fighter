import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  victory: "border-primary text-primary",
  defeat: "border-destructive text-destructive",
  neutral: "border-border text-foreground",
};

export function MatchBanner({
  open,
  title,
  subtitle,
  tone = "neutral",
  className,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  open: boolean;
  /** Victory, Defeat, Round 3 … */
  title: string;
  subtitle?: string;
  tone?: keyof typeof tones;
}) {
  return (
    // The live region stays mounted so screen readers announce the banner when it opens.
    <div role="status" className={cn("w-full", className)} {...props}>
      {open && (
        <div
          className={cn(
            "grid animate-in justify-items-center gap-1 border-y-[length:calc(var(--crit-border,1px)*2)] bg-card/90 px-4 py-3 text-center shadow-[var(--crit-shadow,0_0_#0000)] duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
            tones[tone],
          )}
        >
          <p className="max-w-full truncate font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-3xl leading-tight font-bold tracking-widest uppercase sm:text-4xl">
            {title}
          </p>
          {subtitle && (
            <p className="font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs tracking-widest text-muted-foreground uppercase">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
