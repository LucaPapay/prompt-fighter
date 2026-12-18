import { useLayoutEffect, useRef } from "react";
import { Bomb, Gift, Triangle } from "lucide-react";
import { isMine, resultMs, rules, sectors, spinMs, type Wheel } from "../../shared/wheel";
import { MatchBanner } from "@/components/match-banner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const step = 360 / sectors.length;
const radius = 200;
const x = radius * Math.sin(Math.PI / sectors.length);
const y = -radius * Math.cos(Math.PI / sectors.length);
const wedge = `M0 0 L${-x} ${y} A${radius} ${radius} 0 0 1 ${x} ${y} Z`;

export function TurnWheel({ wheel, round, turn, constraint, now, offset }: {
  wheel: Wheel;
  round: number;
  turn: number;
  constraint?: string;
  now: number;
  offset: number;
}) {
  const disc = useRef<SVGSVGElement>(null);
  const angle = 5 * 360 - sectors.indexOf(wheel.rule) * step;
  const settledAt = wheel.opensAt - resultMs;
  const settled = now >= settledAt;

  // Seek to the room clock so spectators joining during a spin see the same landing.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spin = disc.current!.animate(
      [{ transform: "rotate(0deg)" }, { transform: `rotate(${angle}deg)` }],
      { duration: spinMs, easing: "cubic-bezier(.15,.55,.18,1)", fill: "both" },
    );
    spin.currentTime = Math.max(0, Date.now() + offset - settledAt + spinMs);
    return () => spin.cancel();
  }, [angle, offset, settledAt]);

  return (
    <div className="grid min-h-0 flex-1 place-items-center">
      <Card className="w-full max-w-lg">
        <CardHeader className="justify-items-center">
          <Badge variant="outline">Runde {round} · Zug {turn}/3</Badge>
          <CardTitle>Glücksrad</CardTitle>
          {constraint && <CardDescription role="status"><Badge>Neu vom Game Master</Badge> {constraint}</CardDescription>}
        </CardHeader>
        <CardContent className="grid justify-items-center gap-3">
          <div className="grid justify-items-center">
            <Triangle size={22} fill="currentColor" className="rotate-180" />
            <svg ref={disc} viewBox="-202 -202 404 404" aria-hidden="true"
              className="size-[min(48vh,400px)]" style={{ transform: `rotate(${angle}deg)` }}>
              {sectors.map((rule, index) => {
                const Icon = isMine(rule) ? Bomb : Gift;
                return (
                  <g key={rule} transform={`rotate(${index * step})`}>
                    <path d={wedge} fill={index % 2 ? "var(--color-muted)" : "var(--color-card)"}
                      stroke="var(--color-border)" strokeWidth="2" />
                    <text y="-149" fontSize="16" fontWeight="500" textAnchor="middle" fill="currentColor">{rule}</text>
                    <Icon x={-12} y={-130} color={isMine(rule) ? "var(--color-destructive)" : "currentColor"} />
                  </g>
                );
              })}
              <circle r="23" fill="var(--color-primary)" />
            </svg>
          </div>
          <div className="grid min-h-16 justify-items-center gap-2 text-center" role="status">
            {settled ? (
              <>
                <MatchBanner open title={wheel.rule} tone={wheel.target ? "defeat" : "victory"}
                  subtitle={wheel.target ? `Mine für ${wheel.target}` : "Challenge"} />
                <CardDescription>{rules[wheel.rule]}</CardDescription>
              </>
            ) : (
              <>
                <CardTitle>90 % Challenge · 10 % Mine</CardTitle>
                <CardDescription>Die Regel gilt nur für Zug {turn}.</CardDescription>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
