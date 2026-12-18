import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { RarityBadge, rarityStyles, type Rarity } from "@/components/rarity-badge";

/** The content card for an item. Put it in `ItemSlot`'s `tooltip` or in your own popover. */
export function ItemTooltip({
  name,
  rarity,
  type,
  stats,
  description,
  className,
  ...props
}: ComponentProps<"div"> & {
  name: string;
  rarity: Rarity;
  type?: string;
  stats?: { label: string; value: string }[];
  description?: string;
}) {
  return (
    <div
      className={cn(
        "grid w-56 gap-2 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] border-t-2 border-border bg-popover p-3 text-left text-popover-foreground shadow-lg",
        rarityStyles[rarity].top,
        className,
      )}
      {...props}
    >
      <div className="grid gap-1">
        <span className="text-sm leading-tight font-semibold">{name}</span>
        <span className="flex items-center gap-2">
          <RarityBadge rarity={rarity} />
          {type && (
            <span className="font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] tracking-wide text-muted-foreground uppercase">
              {type}
            </span>
          )}
        </span>
      </div>
      {stats && stats.length > 0 && (
        <dl className="grid gap-0.5 border-t border-border pt-2 text-xs">
          {stats.map((stat, index) => (
            <div key={index} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{stat.label}</dt>
              <dd className="font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}
