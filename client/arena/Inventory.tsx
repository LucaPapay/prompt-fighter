import { useState } from "react";
import { Bomb, ClockPlus, Eye, Hourglass, Rewind, Zap, type LucideIcon } from "lucide-react";
import type { Item, Player, Round } from "../../shared/game";
import { itemBlocked, validSabotage } from "../../shared/items";
import type { Command, Snapshot } from "../../shared/messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const details: Record<Item, { icon: LucideIcon; description: string }> = {
  "Power-up": { icon: Zap, description: "Im nächsten Zug einmal mit dem größeren Modell bauen. Die Limits bleiben gleich." },
  Spion: { icon: Eye, description: "Den gegnerischen Prompt in diesem Zug live mitlesen." },
  Sabotage: { icon: Bomb, description: "Bis zu zehn Wörter an die gegnerische Abgabe anhängen." },
  Zeitdruck: { icon: Hourglass, description: "Die gegnerische Restzeit ab jetzt auf genau 20 Sekunden setzen." },
  Zeitpolster: { icon: ClockPlus, description: "Die eigene Restzeit um 60 Sekunden verlängern." },
  Zurückspulen: { icon: Rewind, description: "Die Gegenseite baut in Zug 3 auf der Version aus Zug 1 auf." },
};

/** Always show at least this many squares so empty slots read as "room for items". */
const minSlots = 3;

/**
 * Square item slots for one player. Both players see both inventories; only the
 * owner can use theirs while the turn is open.
 */
export function Inventory({ player, usable, round, submitted, now, send }: {
  player: Player;
  usable: boolean;
  round: Round;
  submitted: Snapshot["room"]["submitted"];
  now: number;
  send: (command: Command) => void;
}) {
  const turn = round.turns.at(-1)!;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const slots = Math.max(minSlots, player.inventory.length);

  return (
    <div className="grid gap-2">
      <div role="list" aria-label={`Items ${player.name}`} className="flex gap-2">
        {Array.from({ length: slots }, (_, index) => {
          const item = player.inventory[index];
          if (!item) {
            return <Button key={`empty-${index}`} role="listitem" variant="outline" size="icon-lg" disabled aria-label="Leerer Slot" className="border-dashed" />;
          }
          const { icon: Icon, description } = details[item];
          const blocked = usable ? itemBlocked(round, player.side, item, submitted, now) : undefined;
          return (
            <Tooltip key={`${item}-${index}`}>
              {/* Disabled buttons swallow pointer events, so the span keeps the tooltip working. */}
              <TooltipTrigger asChild>
                <span role="listitem">
                  <Button variant="outline" size="icon-lg" aria-label={item} disabled={!usable || turn.revealed || !!blocked}
                    onClick={() => {
                      if (item === "Sabotage") setEditing(!editing);
                      else send({ type: "item", item, deadline: turn.deadline });
                    }}>
                    <Icon />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-medium">{item}</p>
                <p>{blocked ?? description}</p>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {usable && editing && !turn.revealed && (
        <form className="flex items-center gap-2" onSubmit={(event) => {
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
