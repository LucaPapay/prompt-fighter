"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function AchievementToast({
  open,
  title,
  eyebrow = "Achievement unlocked",
  description,
  icon = <Trophy className="size-5" />,
  duration = 6000,
  onDismiss,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  open: boolean;
  title: string;
  /** Small label above the title. */
  eyebrow?: string;
  description?: string;
  icon?: ReactNode;
  /** Milliseconds until `onDismiss` fires. `0` keeps the toast open. */
  duration?: number;
  onDismiss?: () => void;
}) {
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });

  useEffect(() => {
    if (!open || duration <= 0) return;
    const timer = setTimeout(() => dismiss.current?.(), duration);
    return () => clearTimeout(timer);
  // A new title is a new toast, so its timer starts over.
  }, [open, duration, title]);

  return (
    // The live region stays mounted so screen readers announce the toast when it opens.
    <div
      role="status"
      className={cn("fixed right-4 bottom-4 z-50 w-80 max-w-[calc(100vw-2rem)]", className)}
      {...props}
    >
      {open && (
        <div className="flex animate-in items-start gap-3 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] border-border border-l-2 border-l-primary bg-popover p-3 text-popover-foreground shadow-lg duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-[var(--crit-radius,var(--radius-sm))] bg-primary text-primary-foreground"
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] tracking-widest text-primary uppercase">
              {eyebrow}
            </p>
            <p className="truncate text-sm font-semibold">{title}</p>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
            {children}
          </div>
          {onDismiss && (
            <button
              type="button"
              aria-label="Schließen"
              onClick={onDismiss}
              className="-m-1 rounded-[var(--crit-radius,var(--radius-sm))] p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
