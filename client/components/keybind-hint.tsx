import { Fragment, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function KeybindHint({
  keys,
  label,
  className,
  ...props
}: ComponentProps<"span"> & { keys: string[]; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    >
      <span className="inline-flex items-center gap-1">
        {keys.map((key, index) => (
          <Fragment key={index}>
            {index > 0 && <span aria-hidden>+</span>}
            <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-b-2 border-border bg-muted px-1 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] font-medium text-foreground uppercase">
              {key}
            </kbd>
          </Fragment>
        ))}
      </span>
      {label}
    </span>
  );
}
