import { useEffect, useState } from "react";
import { Bomb, ClockPlus, Eye, Hourglass, Rewind, Zap, type LucideIcon } from "lucide-react";
import type { Item, Player, Round } from "../../shared/game";
import { itemBlocked, validSabotage } from "../../shared/items";
import type { Command, Snapshot } from "../../shared/messages";
import { ItemSlot } from "@/components/item-slot";
import { ItemTooltip } from "@/components/item-tooltip";
import { LootPickup } from "@/components/loot-pickup";
import type { Rarity } from "@/components/rarity-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const itemDetails: Record<Item, { icon: LucideIcon; rarity: Rarity; description: string }> = {
  "Power-up": { rarity: "legendary", icon: Zap, description: "Im nächsten Zug einmal mit dem größeren Modell bauen. Die Limits bleiben gleich." },
  Spion: { rarity: "rare", icon: Eye, description: "Den gegnerischen Prompt in diesem Zug live mitlesen." },
  Sabotage: { rarity: "rare", icon: Bomb, description: "Bis zu zehn Wörter an die gegnerische Abgabe anhängen." },
  Zeitdruck: { rarity: "uncommon", icon: Hourglass, description: "Die gegnerische Restzeit ab jetzt auf genau 20 Sekunden setzen." },
  Zeitpolster: { rarity: "common", icon: ClockPlus, description: "Die eigene Restzeit um 60 Sekunden verlängern." },
  Zurückspulen: { rarity: "epic", icon: Rewind, description: "Die Gegenseite baut in Zug 3 auf der Version aus Zug 1 auf." },
};

/** Always show at least this many squares so empty slots read as "room for items". */
const minSlots = 3;

/**
 * Square item slots for one player. Both players see both inventories; only the
 * owner can use theirs while the turn is open.
 */
export function Inventory({ player, usable, round, submitted, now, send, onSabotage }: {
  player: Player;
  usable: boolean;
  round: Round;
  submitted: Snapshot["room"]["submitted"];
  now: number;
  send: (command: Command) => void;
  /** Sabotage needs extra text, so the parent shows a form instead of sending right away. */
  onSabotage: () => void;
}) {
  const turn = round.turns.at(-1)!;
  const stacks = [...new Set(player.inventory)];
  const slots = Math.max(minSlots, stacks.length);

  return (
    <div role="list" aria-label={`Items ${player.name}`} className="flex gap-1.5">
      {Array.from({ length: slots }, (_, index) => {
        const item = stacks[index];
        if (!item) return <ItemSlot key={`empty-${index}`} role="listitem" className="size-10" disabled />;
        const { icon: Icon, rarity, description } = itemDetails[item];
        const blocked = usable ? itemBlocked(round, player.side, item, submitted, now) : undefined;
        return (
          <ItemSlot key={item} role="listitem" className="size-10" label={item} rarity={rarity}
            quantity={player.inventory.filter((owned) => owned === item).length}
            disabled={!usable || turn.revealed || !!blocked}
            tooltip={<ItemTooltip name={item} rarity={rarity} description={blocked ?? description} />}
            onClick={() => {
              if (item === "Sabotage") onSabotage();
              else send({ type: "item", item, deadline: turn.deadline });
            }}>
            <Icon />
          </ItemSlot>
        );
      })}
    </div>
  );
}

/** Extra words for Sabotage, shown under the player card while it is being used. */
export function SabotageForm({ player, round, submitted, now, send, onDone }: {
  player: Player;
  round: Round;
  submitted: Snapshot["room"]["submitted"];
  now: number;
  send: (command: Command) => void;
  onDone: () => void;
}) {
  const turn = round.turns.at(-1)!;
  const [text, setText] = useState("");
  return (
    <form className="flex items-center gap-2" onSubmit={(event) => {
      event.preventDefault();
      if (!validSabotage(text)) return;
      send({ type: "item", item: "Sabotage", text, deadline: turn.deadline });
      onDone();
    }}>
      <Input aria-label="Sabotage" placeholder="Zusatz zum gegnerischen Prompt (max. 10 Wörter)"
        value={text} onChange={(event) => setText(event.target.value)} maxLength={200} />
      <Button size="sm" disabled={!validSabotage(text) || !!itemBlocked(round, player.side, "Sabotage", submitted, now)}>
        Anhängen
      </Button>
    </form>
  );
}

/** Briefly shows a freshly won item next to the winner's inventory. */
export function LootDrop({ item, className }: { item?: Item; className?: string }) {
  const [shown, setShown] = useState<Item>();
  useEffect(() => {
    if (!item) return;
    setShown(item);
    const timer = setTimeout(() => setShown(undefined), 5000);
    return () => clearTimeout(timer);
  }, [item]);
  if (!shown) return null;
  const { icon: Icon, rarity } = itemDetails[shown];
  return <LootPickup className={className} entries={[{ id: shown, name: shown, rarity, icon: <Icon /> }]} />;
}
