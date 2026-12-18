import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export const rarityStyles: Record<Rarity, { label: string; text: string; border: string; top: string }> = {
  common: { label: "Common", text: "text-rarity-common", border: "border-rarity-common", top: "border-t-rarity-common" },
  uncommon: { label: "Uncommon", text: "text-rarity-uncommon", border: "border-rarity-uncommon", top: "border-t-rarity-uncommon" },
  rare: { label: "Rare", text: "text-rarity-rare", border: "border-rarity-rare", top: "border-t-rarity-rare" },
  epic: { label: "Epic", text: "text-rarity-epic", border: "border-rarity-epic", top: "border-t-rarity-epic" },
  legendary: { label: "Legendary", text: "text-rarity-legendary", border: "border-rarity-legendary", top: "border-t-rarity-legendary" },
};

export function RarityBadge({
  rarity,
  label = rarityStyles[rarity].label,
  className,
  ...props
}: ComponentProps<"span"> & { rarity: Rarity; label?: string }) {
  return (
    <span
      data-rarity={rarity}
      className={cn(
        "inline-flex h-5 items-center rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] px-1.5 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] font-semibold tracking-widest uppercase",
        rarityStyles[rarity].text,
        rarityStyles[rarity].border,
        className,
      )}
      {...props}
    >
      {label}
    </span>
  );
}
