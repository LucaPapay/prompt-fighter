import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { rarityStyles, type Rarity } from "@/components/rarity-badge";

export type LootPickupEntry = {
  id: string;
  name: string;
  rarity: Rarity;
  quantity?: number;
  icon?: ReactNode;
};

/** Newest entry last. Trim `entries` yourself to expire old rows. */
export function LootPickup({
  entries,
  className,
  ...props
}: ComponentProps<"ol"> & { entries: LootPickupEntry[] }) {
  return (
    <ol
      aria-label="Picked up"
      aria-live="polite"
      className={cn("grid w-64 max-w-full grid-cols-1 gap-1", className)}
      {...props}
    >
      {entries.map(({ id, name, rarity, quantity, icon }) => (
        <li
          key={id}
          className={cn(
            "flex animate-in items-center gap-2 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] border-l-4 shadow-[var(--crit-shadow,0_0_#0000)] bg-card/90 py-1 pr-2 pl-1.5 text-card-foreground duration-200 fade-in slide-in-from-left-2 motion-reduce:animate-none",
            rarityStyles[rarity].border,
          )}
        >
          {icon && (
            <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center [&_svg]:size-4", rarityStyles[rarity].text)}>
              {icon}
            </span>
          )}
          <span className="sr-only">{rarityStyles[rarity].label}:</span>
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs font-semibold",
              rarityStyles[rarity].text,
            )}
          >
            {name}
          </span>
          {quantity !== undefined && quantity > 1 && (
            <span className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">×{quantity}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
