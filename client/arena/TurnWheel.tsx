import { useLayoutEffect, useRef } from "react";
import { maxRounds } from "../../shared/game";
import { Gift, Trophy, Zap } from "lucide-react";
import { isEffect, resultMs, ruleText, sectors, spinMs, type Wheel } from "../../shared/wheel";
import { royaleRounds, royaleRules, royaleSectors, type RoyaleWheel } from "../../shared/royale";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const tile = 176; // px, tile width incl. gap

type SpinProps = { round: number; now: number; offset: number };

export function TurnWheel({ wheel, taskId, ...timing }: SpinProps & { wheel: Wheel; taskId: string }) {
  return <WheelReel {...timing} wheel={wheel} rules={sectors} rounds={maxRounds} effectOf={isEffect}
    hint="Geschenk für den Challenge-Sieg · Violetter Blitz für einen Effekt ohne Item"
    description={<><b>{wheel.rule} · {isEffect(wheel.rule) ? "Für beide · Kein Item" : "Item-Challenge"}</b> — {ruleText(wheel.rule, taskId)}</>} />;
}

export function RoyaleReel({ wheel, ...timing }: SpinProps & { wheel: RoyaleWheel }) {
  return <WheelReel {...timing} wheel={wheel} rules={royaleSectors} rounds={royaleRounds}
    hint="Die Sonderregel gilt für alle und verändert die Rundenpunkte."
    description={<><b>{wheel.rule}</b> · {royaleRules[wheel.rule]}</>} />;
}

function WheelReel<R extends string>({ wheel, rules, rounds, round, now, offset, effectOf, hint, description }: SpinProps & {
  wheel: { rule: R; opensAt: number };
  rules: R[];
  rounds: number;
  effectOf?: (rule: R) => boolean;
  hint: string;
  description: React.ReactNode;
}) {
  const landLoop = Math.ceil(24 / rules.length);
  const strip = Array.from({ length: landLoop + 2 }, () => rules).flat();
  const reel = useRef<HTMLDivElement>(null);
  const landing = landLoop * rules.length + rules.indexOf(wheel.rule);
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
            const effect = effectOf?.(rule);
            return (
              <div key={index} className="h-full shrink-0 px-1" style={{ width: tile }}>
                <div data-crit-surface
                  className={cn("grid h-full place-content-center justify-items-center gap-1 border bg-muted text-sm",
                    effect && "border-violet-500 bg-violet-100 text-violet-950",
                    won && (effect ? "bg-violet-700 text-white" : "bg-primary text-primary-foreground"))}>
                  {effect ? <Zap size={20} /> : effectOf ? <Gift size={20} /> : <Trophy size={20} />}
                  {rule}
                </div>
              </div>
            );
          })}
        </div>
        <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary" aria-hidden="true" />
      </div>
      <div className="flex items-center justify-center gap-2 px-4 text-center">
        <Badge variant="outline">Runde {round}/{rounds}</Badge>
        <CardDescription>{settled ? description : hint}</CardDescription>
      </div>
    </Card>
  );
}
