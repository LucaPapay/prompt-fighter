import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { rarityStyles, type Rarity } from "@/components/rarity-badge";

export function ItemSlot({
  label,
  rarity,
  quantity,
  selected,
  tooltip,
  className,
  children,
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> & {
  /** Accessible name. Omit for an empty slot. */
  label?: string;
  rarity?: Rarity;
  quantity?: number;
  selected?: boolean;
  /** Shown on hover and keyboard focus, for example an `ItemTooltip`. */
  tooltip?: ReactNode;
}) {
  const tooltipId = useId();
  return (
    <span className="group/slot relative inline-flex">
      <button
        type="button"
        aria-label={label ?? "Empty slot"}
        aria-pressed={selected}
        aria-describedby={tooltip ? tooltipId : undefined}
        className={cn(
          "relative flex size-14 items-center justify-center rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] bg-muted text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-accent motion-reduce:transition-none [&_svg]:size-6",
          rarity ? rarityStyles[rarity].border : "border-border",
          !children && "border-dashed bg-transparent",
          className,
        )}
        {...props}
      >
        {children}
        {quantity !== undefined && quantity > 1 && (
          <span className="absolute right-0.5 bottom-0 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] font-semibold tabular-nums">
            {quantity}
          </span>
        )}
      </button>
      {tooltip && (
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 opacity-0 transition-opacity group-focus-within/slot:visible group-focus-within/slot:opacity-100 group-hover/slot:visible group-hover/slot:opacity-100 motion-reduce:transition-none"
        >
          {tooltip}
        </span>
      )}
    </span>
  );
}
