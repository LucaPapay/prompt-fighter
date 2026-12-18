import { useState } from "react";
import { items, type Item, type Player, type Round } from "../../shared/game";
import { itemBlocked, validSabotage } from "../../shared/items";
import type { Command, Snapshot } from "../../shared/messages";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const descriptions: Record<Item, string> = {
  "Power-up": "Im nächsten Zug einmal mit dem größeren Modell bauen. Die Limits bleiben gleich.",
  Spion: "Den gegnerischen Prompt in diesem Zug live mitlesen.",
  Sabotage: "Bis zu zehn Wörter an die gegnerische Abgabe anhängen.",
  Zeitdruck: "Die gegnerische Restzeit ab jetzt auf genau 20 Sekunden setzen.",
  Zeitpolster: "Die eigene Restzeit um 60 Sekunden verlängern.",
  Zurückspulen: "Die Gegenseite baut in Zug 3 auf der Version aus Zug 1 auf.",
};

export function Inventory({ player, round, submitted, now, send }: {
  player: Player;
  round: Round;
  submitted: Snapshot["room"]["submitted"];
  now: number;
  send: (command: Command) => void;
}) {
  const turn = round.turns.at(-1)!;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label>Items</Label>
      {!player.inventory.length && (
        <CardDescription>In Zug 2 jeder Runde gibt es ein zufälliges Item. Ungenutzte Items bleiben im Raum.</CardDescription>
      )}
      {items.map((item) => {
        const count = player.inventory.filter((held) => held === item).length;
        if (!count) return null;
        const blocked = itemBlocked(round, player.side, item, submitted, now);
        return (
          <Tooltip key={item}>
            <TooltipTrigger asChild>
              <span>
                <Button size="sm" variant="outline" disabled={!!blocked} onClick={() => {
                  if (item === "Sabotage") setEditing(!editing);
                  else send({ type: "item", item, deadline: turn.deadline });
                }}>
                  {item}{count > 1 && ` × ${count}`}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{blocked ?? descriptions[item]}</TooltipContent>
          </Tooltip>
        );
      })}
      {editing && (
        <form className="flex flex-1 items-center gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!validSabotage(text)) return;
          send({ type: "item", item: "Sabotage", text, deadline: turn.deadline });
          setEditing(false);
          setText("");
        }}>
          <Input aria-label="Sabotage" placeholder="Zusatz zum gegnerischen Prompt (max. 10 Wörter)"
            value={text} onChange={(event) => setText(event.target.value)} maxLength={200} />
          <Button size="sm" disabled={!validSabotage(text) || !!itemBlocked(round, player.side, "Sabotage", submitted, now)}>
            Anhängen
          </Button>
        </form>
      )}
    </div>
  );
}
