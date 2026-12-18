import { memo, useState } from "react";
import type { Room, Round } from "../../shared/game";
import { previewDocument } from "../preview/preview";
import { WebPreview, WebPreviewBody } from "@/components/ai-elements/web-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export const MatchGallery = memo(function MatchGallery({ rounds, titles, players }: {
  rounds: Round[];
  titles: string[];
  players: Room["players"];
}) {
  const [expanded, setExpanded] = useState<number>();
  const columns = expanded ? "grid-cols-1" : rounds.length === 2 ? "grid-cols-2" : "grid-cols-3";

  return (
    <div className={`grid min-h-0 flex-1 grid-rows-1 gap-4 ${columns}`}>
      {rounds.map((round, index) => (
        <Card key={round.number} className={expanded && expanded !== round.number ? "hidden" : "min-h-0 min-w-0 gap-3 py-3"}>
          <CardHeader>
            <CardTitle>Runde {round.number} · {titles[index]}</CardTitle>
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => setExpanded(expanded ? undefined : round.number)}>
                {expanded ? "Alle Runden" : "Vergrößern"}
              </Button>
            </CardAction>
          </CardHeader>
          <div className={`grid min-h-0 flex-1 gap-3 px-4 ${expanded ? "grid-cols-2 grid-rows-1" : "grid-rows-2"}`}>
            {players.map((player) => {
              if (!player) return null;
              const { side, name } = player;
              const preview = previewDocument(round, undefined, {}, side);
              return (
                <section key={side} className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-2">
                  <Label>{side} · {name} {round.verdict?.winnerSide === side && <Badge>Rundensieg</Badge>}</Label>
                  {preview ? (
                    <WebPreview data-crit-surface>
                      <WebPreviewBody srcDoc={preview} title={`Runde ${round.number} · ${side} · ${name}`} referrerPolicy="no-referrer" />
                    </WebPreview>
                  ) : <p>Keine Version vorhanden.</p>}
                </section>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
});
