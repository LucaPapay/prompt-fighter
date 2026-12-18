import type { Player, Side } from "../../shared/game";
import type { Command, Snapshot } from "../../shared/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export function WaitingRoom({ room, me, player, send }: {
  room: Snapshot["room"];
  me: Side;
  player: (side: Side) => Player | undefined;
  send: (command: Command) => void;
}) {
  const ready = player(me)?.ready;
  return (
    <Card className="m-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Warteraum · {room.code}</CardTitle>
        <CardDescription>Das Spiel beginnt, sobald beide bereit sind.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {(["A", "B"] as const).map((side) => (
          <div key={side} className="flex items-center justify-between gap-2">
            <Label>{side} · {player(side)?.name ?? "Platz frei"} {me === side ? "(Sie)" : ""}</Label>
            <Badge variant={player(side)?.ready ? "default" : "outline"}>{player(side)?.ready ? "Bereit" : "Warten"}</Badge>
          </div>
        ))}
        <Button disabled={ready} onClick={() => send({ type: "ready" })}>
          {ready ? "Bereit · Warten auf Gegenseite" : "Bereit"}
        </Button>
      </CardContent>
    </Card>
  );
}
