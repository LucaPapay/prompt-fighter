import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type OnlineStatus = "online" | "in-game" | "away" | "offline";

const statuses: Record<OnlineStatus, { label: string; dot: string }> = {
  online: { label: "Online", dot: "bg-success" },
  "in-game": { label: "In game", dot: "bg-primary" },
  away: { label: "Away", dot: "bg-warning" },
  offline: { label: "Offline", dot: "border-[length:var(--crit-border,1px)] border-muted-foreground" },
};

export function OnlineStatusBadge({
  status,
  label = statuses[status].label,
  className,
  ...props
}: ComponentProps<"span"> & { status: OnlineStatus; label?: string }) {
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn("size-2 shrink-0 rounded-full", statuses[status].dot)}
      />
      {label}
    </span>
  );
}
