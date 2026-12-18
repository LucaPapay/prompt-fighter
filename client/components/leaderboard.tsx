import type { ComponentProps } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type LeaderboardEntry = {
  id: string;
  rank: number;
  name: string;
  value: number;
  /** Places gained (+) or lost (−) since the last update. */
  change?: number;
};

/** Rows render in the given order: sort `entries` yourself. */
export function Leaderboard({
  entries,
  player,
  caption,
  valueLabel = "Score",
  locale = "en-US",
  className,
  ...props
}: ComponentProps<"div"> & {
  entries: LeaderboardEntry[];
  /** The local player's name, highlighted when listed. */
  player?: string;
  caption?: string;
  /** Header of the value column. */
  valueLabel?: string;
  /** Fixed by default so server and client render the same digits. */
  locale?: string;
}) {
  const format = new Intl.NumberFormat(locale);
  const showChange = entries.some((e) => e.change !== undefined);
  const head = "px-2 py-1.5 text-right text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase";
  const cell = "px-2 py-1.5 text-right tabular-nums";

  return (
    <div
      className={cn(
        "max-w-full overflow-x-auto rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card text-card-foreground",
        className,
      )}
      {...props}
    >
      <table className="w-full min-w-64 border-collapse font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-sm">
        {caption && (
          <caption className="border-b border-border px-2 py-1.5 text-left text-xs font-semibold tracking-widest text-primary uppercase">
            {caption}
          </caption>
        )}
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cn(head, "w-8")}>
              #
            </th>
            <th scope="col" className={cn(head, "text-left")}>
              Spieler
            </th>
            {showChange && (
              <th scope="col" className={cn(head, "w-12")}>
                <span className="sr-only">Change</span>
              </th>
            )}
            <th scope="col" className={head}>
              {valueLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ id, rank, name, value, change }) => {
            const top = rank >= 1 && rank <= 3;
            return (
              <tr
                key={id}
                aria-current={name === player ? "true" : undefined}
                className={cn("border-b border-border/50 last:border-b-0", name === player && "bg-primary/15")}
              >
                <td className={cn(cell, top ? "font-bold text-foreground" : "text-muted-foreground")}>{rank}</td>
                <th
                  scope="row"
                  className={cn(
                    "max-w-40 truncate px-2 py-1.5 text-left",
                    top ? "font-bold" : "font-semibold",
                    name === player && "text-primary",
                  )}
                >
                  {name}
                </th>
                {showChange && (
                  <td className={cn(cell, "text-xs", change ? (change > 0 ? "text-success" : "text-destructive") : "text-muted-foreground")}>
                    {change ? (
                      <span className="inline-flex items-center justify-end gap-0.5">
                        {change > 0 ? <ArrowUp aria-hidden className="size-3" /> : <ArrowDown aria-hidden className="size-3" />}
                        <span className="sr-only">{change > 0 ? "Up" : "Down"} </span>
                        {Math.abs(change)}
                      </span>
                    ) : (
                      <>
                        <span aria-hidden>–</span>
                        <span className="sr-only">No change</span>
                      </>
                    )}
                  </td>
                )}
                <td className={cn(cell, top && "font-bold")}>{format.format(value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
