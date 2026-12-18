import { useEffect, useState } from "react";
import type { Side } from "../shared/game";
import { Arena } from "./arena/Arena";
import { Lobby } from "./lobby/Lobby";
import { WaitingRoom } from "./lobby/WaitingRoom";
import { ThemePicker } from "./dev/ThemePicker";
import { useConnection } from "./use-connection";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { OnlineStatusBadge } from "@/components/online-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

export function App() {
  const { state, rooms, drafts, spyText, live, turnSeconds, connected, error, setError, offset, send } = useConnection();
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
        {!connected && <OnlineStatusBadge status="away" label="Verbinden …" />}
        {state?.side === "viewer" && <Badge variant="outline">Zuschauermodus</Badge>}
        <div className="ml-auto flex items-center gap-2">
          {room && <Button variant="ghost" onClick={() => send({ type: "leave" })}>Verlassen</Button>}
          {import.meta.env.DEV && <ThemePicker />}
        </div>
      </header>
      <Separator />
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {!state ? (
        <Lobby rooms={rooms} connected={connected} live={live} turnSeconds={turnSeconds} send={send} />
      ) : !state.room.game ? (
        <WaitingRoom room={state.room} me={state.side} player={player} send={send} copied={copied} onCopy={copyCode} />
      ) : (
        <Arena state={state} game={state.room.game} player={player} drafts={drafts} spyText={spyText} live={live} offset={offset} send={send} />
      )}
    </main>
  );
}
