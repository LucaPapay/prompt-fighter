import { useLayoutEffect, useRef } from "react";
import { Gift } from "lucide-react";
import { resultMs, rules, sectors, spinMs, type Wheel } from "../../shared/wheel";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const tile = 176; // px, tile width incl. gap
const landLoop = Math.ceil(24 / sectors.length);
const loops = landLoop + 2;
const strip = Array.from({ length: loops }, () => sectors).flat();

/** Horizontal case-opening reel across the top. The arena stays visible below it. */
export function TurnWheel({ wheel, round, turn, now, offset }: {
  wheel: Wheel;
  round: number;
  turn: number;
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
            return (
              <div key={index} className="h-full shrink-0 px-1" style={{ width: tile }}>
                <div data-crit-surface
                  className={cn("grid h-full place-content-center justify-items-center gap-1 border bg-muted text-sm",
                    won && "bg-primary text-primary-foreground")}>
                  <Gift size={20} />
                  {rule}
                </div>
              </div>
            );
          })}
        </div>
        <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary" aria-hidden="true" />
      </div>
      <div className="flex items-center justify-center gap-2 px-4 text-center">
        <Badge variant="outline">Runde {round} · Zug {turn}/3</Badge>
        {settled ? (
          <CardDescription>
            <b>{wheel.rule}</b> — {rules[wheel.rule]}
          </CardDescription>
        ) : (
          <CardDescription>Wer die Challenge gewinnt, erhält ein zufälliges Item.</CardDescription>
        )}
      </div>
    </Card>
  );
}
