import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import {
  OnlineStatusBadge,
  type OnlineStatus,
} from "@/components/online-status-badge";
import { RankBadge } from "@/components/rank-badge";

export function PlayerCard({
  name,
  avatarUrl,
  status,
  statusLabel,
  rank,
  level,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  name: string;
  avatarUrl?: string;
  status: OnlineStatus;
  statusLabel?: string;
  rank?: string;
  level?: number;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card p-3 text-card-foreground",
        status === "offline" && "opacity-60",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-muted font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-sm font-semibold uppercase"
      >
        {avatarUrl ? (
          // Plain <img> keeps the component usable outside Next.js.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          name.slice(0, 2)
        )}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <span className="truncate text-sm leading-none font-semibold">{name}</span>
        <OnlineStatusBadge status={status} label={statusLabel} />
      </div>
      {rank && <RankBadge label={rank} level={level} className="max-sm:hidden" />}
      {children}
    </div>
  );
}
