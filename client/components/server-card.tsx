import type { ComponentProps } from "react";
import { LoaderCircle, Star, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type ServerStatus = "online" | "full" | "offline";

const tag = "font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] tracking-wide uppercase";
const action =
  "inline-flex h-8 items-center justify-center gap-2 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] px-3 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-xs font-semibold tracking-wide uppercase outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

export function ServerCard({
  name,
  status,
  players,
  maxPlayers,
  ping,
  map,
  mode,
  region,
  favorite,
  joining,
  onFavoriteChange,
  onJoin,
  joinDisabled,
  className,
  ...props
}: ComponentProps<"div"> & {
  name: string;
  status: ServerStatus;
  players: number;
  maxPlayers: number;
  /** Milliseconds. */
  ping?: number;
  map?: string;
  mode?: string;
  region?: string;
  favorite?: boolean;
  /** Shows the join button as pending. */
  joining?: boolean;
  onFavoriteChange?: (favorite: boolean) => void;
  onJoin?: () => void;
  joinDisabled?: boolean;
}) {
  const offline = status === "offline";
  const details = [mode, map, region].filter(Boolean).join(" · ");

  return (
    <div
      data-status={status}
      className={cn(
        "flex items-center gap-3 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card p-3 text-card-foreground",
        offline && "opacity-60",
        className,
      )}
      {...props}
    >
      {onFavoriteChange && (
        <button
          type="button"
          aria-label={`Favorite ${name}`}
          aria-pressed={!!favorite}
          onClick={() => onFavoriteChange(!favorite)}
          className="rounded-[var(--crit-radius,var(--radius-sm))] p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-warning"
        >
          <Star aria-hidden className={cn("size-4", favorite && "fill-current")} />
        </button>
      )}
      <div className="grid min-w-0 flex-1 gap-1">
        <span className="truncate text-sm leading-none font-semibold">{name}</span>
        {details && (
          <span className={cn(tag, "truncate text-muted-foreground")}>{details}</span>
        )}
      </div>
      <span
        className={cn(
          tag,
          "inline-flex shrink-0 items-center gap-1.5 tabular-nums",
          status === "full" ? "text-warning" : "text-muted-foreground",
        )}
      >
        <Users aria-hidden className="size-3.5" />
        {offline ? "Offline" : `${players}/${maxPlayers}`}
        {!offline && <span className="sr-only"> players{status === "full" && " (full)"}</span>}
      </span>
      {ping !== undefined && !offline && (
        <span
          className={cn(
            tag,
            "w-12 shrink-0 text-right tabular-nums max-sm:hidden",
            ping < 60 ? "text-success" : ping < 120 ? "text-warning" : "text-destructive",
          )}
        >
          {ping} ms
        </span>
      )}
      {onJoin && (
        <button
          type="button"
          aria-busy={joining}
          disabled={status !== "online" || joining || joinDisabled}
          onClick={onJoin}
          className={cn(
            action,
            "border-primary bg-primary text-primary-foreground hover:bg-primary/85",
          )}
        >
          {joining && (
            <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:hidden" />
          )}
          {status === "full" ? "Voll" : "Beitreten"}
        </button>
      )}
    </div>
  );
}

export function ServerCardSkeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-[3.625rem] animate-pulse items-center gap-3 rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card p-3 motion-reduce:animate-none",
        className,
      )}
      {...props}
    >
      <span className="h-3 w-40 max-w-[50%] rounded-[var(--crit-radius,var(--radius-sm))] bg-muted" />
      <span className="ml-auto h-3 w-12 rounded-[var(--crit-radius,var(--radius-sm))] bg-muted" />
      <span className="h-8 w-16 rounded-[var(--crit-radius,var(--radius-sm))] bg-muted" />
    </div>
  );
}
