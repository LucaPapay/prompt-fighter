import type { ComponentProps, ReactNode } from "react";
import { Coins } from "lucide-react";
import { cn } from "@/lib/utils";

export function CurrencyCounter({
  amount,
  label = "Coins",
  icon = <Coins />,
  change,
  locale = "en-US",
  className,
  ...props
}: ComponentProps<"div"> & {
  amount: number;
  /** Currency name, read by screen readers. */
  label?: string;
  icon?: ReactNode;
  /** Last gain or loss, shown next to the amount. */
  change?: number;
  /** Fixed by default so server and client render the same digits. */
  locale?: string;
}) {
  const format = new Intl.NumberFormat(locale);
  const gained = (change ?? 0) > 0;
  const size = change ? format.format(Math.abs(change)) : undefined;

  return (
    <div
      role="img"
      aria-label={`${label}: ${format.format(amount)}${size ? `, ${gained ? "gained" : "spent"} ${size}` : ""}`}
      className={cn(
        "inline-flex items-center gap-2 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card py-1 pr-2.5 pl-1.5 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-card-foreground tabular-nums",
        className,
      )}
      {...props}
    >
      <span aria-hidden className="flex size-6 items-center justify-center text-warning [&_svg]:size-5">
        {icon}
      </span>
      <span aria-hidden className="text-lg leading-none font-semibold">
        {format.format(amount)}
      </span>
      {size && (
        <span
          aria-hidden
          key={`${amount}:${change}`}
          className={cn(
            "animate-in text-xs font-semibold duration-300 fade-in slide-in-from-bottom-1 motion-reduce:animate-none",
            gained ? "text-success" : "text-destructive",
          )}
        >
          {gained ? "+" : "−"}
          {size}
        </span>
      )}
    </div>
  );
}
