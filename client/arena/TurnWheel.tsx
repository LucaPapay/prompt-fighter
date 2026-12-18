import { useLayoutEffect, useRef } from "react";
import { maxRounds } from "../../shared/game";
import { Gift, Zap } from "lucide-react";
import { isEffect, resultMs, ruleText, sectors, spinMs, type Wheel } from "../../shared/wheel";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const tile = 176; // px, tile width incl. gap
const landLoop = Math.ceil(24 / sectors.length);
const loops = landLoop + 2;
const strip = Array.from({ length: loops }, () => sectors).flat();

/** Horizontal case-opening reel across the top. The arena stays visible below it. */
export function TurnWheel({ wheel, taskId, round, now, offset }: {
  wheel: Wheel;
  taskId: string;
  round: number;
  now: number;
  offset: number;
}) {
  const reel = useRef<HTMLDivElement>(null);
  const landing = landLoop * sectors.length + sectors.indexOf(wheel.rule);
  // Small per-spin jitter so it doesn't always stop dead center of the tile.
  const jitter = ((wheel.opensAt % 97) / 97 - 0.5) * tile * 0.6;
  const target = -(landing * tile + tile / 2) + jitter;
  const settledAt = wheel.opensAt - resultMs;
  const settled = now >= settledAt;

  // Seek to the room clock so spectators joining during a spin see the same landing.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spin = reel.current!.animate(
      [{ transform: `translateX(${-tile / 2}px)` }, { transform: `translateX(${target}px)` }],
      { duration: spinMs, easing: "cubic-bezier(.12,.6,.15,1)", fill: "both" },
    );
    spin.currentTime = Math.max(0, Date.now() + offset - settledAt + spinMs);
    return () => spin.cancel();
  }, [target, offset, settledAt]);

  return (
    <Card className="gap-2 overflow-hidden py-3" role="status">
      <div className="relative h-24 overflow-hidden">
        <div ref={reel} className="absolute top-0 left-1/2 flex h-full" style={{ transform: `translateX(${target}px)` }}>
          {strip.map((rule, index) => {
            const won = settled && index === landing;
            const effect = isEffect(rule);
            return (
              <div key={index} className="h-full shrink-0 px-1" style={{ width: tile }}>
                <div data-crit-surface
                  className={cn("grid h-full place-content-center justify-items-center gap-1 border bg-muted text-sm",
                    effect && "border-violet-500 bg-violet-100 text-violet-950",
                    won && (effect ? "bg-violet-700 text-white" : "bg-primary text-primary-foreground"))}>
                  {effect ? <Zap size={20} /> : <Gift size={20} />}
                  {rule}
                </div>
              </div>
            );
          })}
        </div>
        <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary" aria-hidden="true" />
      </div>
      <div className="flex items-center justify-center gap-2 px-4 text-center">
        <Badge variant="outline">Runde {round}/{maxRounds}</Badge>
        {settled ? (
          <CardDescription>
            <b>{wheel.rule} · {isEffect(wheel.rule) ? "Für beide · Kein Item" : "Item-Challenge"}</b> — {ruleText(wheel.rule, taskId)}
          </CardDescription>
        ) : (
          <CardDescription>Geschenk für den Challenge-Sieg · Violetter Blitz für einen Effekt ohne Item</CardDescription>
        )}
      </div>
    </Card>
  );
}
