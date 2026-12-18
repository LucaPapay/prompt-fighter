import { useEffect, useState } from "react";
import type { Side } from "../shared/game";
import { Arena } from "./arena/Arena";
import { Lobby } from "./lobby/Lobby";
import { WaitingRoom } from "./lobby/WaitingRoom";
import { useConnection } from "./use-connection";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

export function App() {
  const { state, rooms, drafts, live, turnSeconds, connected, error, setError, offset, send } = useConnection();
  const [copied, setCopied] = useState(false);
  const room = state?.room;
  const player = (side: Side) => room?.players[side === "A" ? 0 : 1];

  useEffect(() => setCopied(false), [room?.code]);

  async function copyCode() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Bitte den Raumcode markieren und manuell kopieren.");
    }
  }

  return (
    <main className="flex h-dvh flex-col gap-4 p-4">
      <header className="flex items-center gap-3">
        <Label>Prompt Fighter</Label>
        <Badge variant="secondary">{!connected ? "Verbinden …" : live ? "Live · KI" : "Lokale Demo"}</Badge>
        {state?.side === "viewer" && <Badge variant="outline">Zuschauermodus</Badge>}
        {room && (
          <>
            <Badge variant="outline" className="ml-auto">Raum <span id="room-code">{room.code}</span></Badge>
            <Button variant="outline" onClick={copyCode}>{copied ? "Kopiert" : "Code kopieren"}</Button>
            <Button variant="ghost" onClick={() => send({ type: "leave" })}>Verlassen</Button>
          </>
        )}
      </header>
      <Separator />
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {!state ? (
        <Lobby rooms={rooms} connected={connected} live={live} turnSeconds={turnSeconds} send={send} />
      ) : !state.room.game ? (
        <WaitingRoom room={state.room} me={state.side} player={player} send={send} />
      ) : (
        <Arena state={state} game={state.room.game} player={player} drafts={drafts} live={live} offset={offset} send={send} />
      )}
    </main>
  );
}
