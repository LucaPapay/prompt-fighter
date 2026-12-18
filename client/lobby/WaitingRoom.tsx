import type { Player, Side } from "../../shared/game";
import type { Command, Snapshot } from "../../shared/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlayerCard } from "@/components/player-card";

export function WaitingRoom({ room, me, player, send }: {
  room: Snapshot["room"];
  me: Snapshot["side"];
  player: (side: Side) => Player | undefined;
  send: (command: Command) => void;
}) {
  const ready = me !== "viewer" && player(me)?.ready;
  return (
    <Card className="m-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Warteraum · {room.code}</CardTitle>
        <CardDescription>Das Spiel beginnt, sobald beide bereit sind.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {(["A", "B"] as const).map((side) => {
          const seat = player(side);
          return (
            <PlayerCard key={side} name={`${side} · ${seat?.name ?? "Platz frei"}${me === side ? " (Sie)" : ""}`}
              status={!seat ? "offline" : seat.ready ? "online" : "away"}
              statusLabel={!seat ? "Nicht verbunden" : seat.ready ? "Bereit" : "Warten"} />
          );
        })}
        {me !== "viewer" && (
          <Button disabled={ready} onClick={() => send({ type: "ready" })}>
            {ready ? "Bereit · Warten auf Gegenseite" : "Bereit"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
