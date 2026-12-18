import { useEffect, useState } from "react";
import type { Side } from "../shared/game";
import { Arena } from "./arena/Arena";
import { GameHistory } from "./lobby/GameHistory";
import { invitation } from "./session";
import { Lobby } from "./lobby/Lobby";
import { WaitingRoom } from "./lobby/WaitingRoom";
import { useConnection } from "./use-connection";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { OnlineStatusBadge } from "@/components/online-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

export function App() {
  const { state, rooms, games, replay, historyError, drafts, spyText, opponentMask, live, turnSeconds, connected, error, setError, offset, send } = useConnection();
  const [copied, setCopied] = useState<"code" | "watch" | "join">();
  const room = state?.room;
  const player = (side: Side) => room?.players[side === "A" ? 0 : 1];

  useEffect(() => setCopied(undefined), [room?.code]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(undefined), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(mode: "code" | "join" | "watch") {
    if (!room) return;
    const text = mode === "code" ? room.code : invitation(room.code, mode);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(mode);
    } catch {
      setError(`Bitte manuell kopieren – ${text}`);
    }
  }

  return (
    <main inert={!connected && !!state} className="flex h-dvh flex-col gap-4 p-4">
      <header className="flex items-center gap-3">
        <Label>Prompt Fighter</Label>
        {!connected && <OnlineStatusBadge status="away" label="Verbinden …" />}
        {state?.side === "viewer" && <Badge variant="outline">Zuschauermodus</Badge>}
        {state?.offline.map((side) => <Badge key={side} variant="secondary">{player(side)?.name} · Platz reserviert</Badge>)}
        <div className="ml-auto flex items-center gap-2">
          {connected && (!room?.game || room.game.status === "finished") && (
            <GameHistory games={games} replay={replay} error={historyError} send={send} />
          )}
          {room && !room.players[1] && state?.side !== "viewer" && (
            <Button variant="outline" onClick={() => copy("join")}>{copied === "join" ? "Kopiert" : "Einladungslink kopieren"}</Button>
          )}
          {room && <Button variant="outline" onClick={() => copy("watch")}>
            {copied === "watch" ? "Kopiert" : "Zuschauerlink kopieren"}
          </Button>}
          {room && <Button variant="ghost" disabled={!connected} onClick={() => send({ type: "leave" })}>Verlassen</Button>}
          {!state && <Button variant="outline" asChild><a href="/bluff">Echt KI? spielen</a></Button>}
        </div>
      </header>
      <Separator />
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {!state ? (
        <Lobby rooms={rooms} connected={connected} live={live} turnSeconds={turnSeconds} send={send} />
      ) : !state.room.game ? (
        <WaitingRoom room={state.room} me={state.side} player={player} send={send} copied={copied === "code"} onCopy={() => copy("code")} />
      ) : (
        <Arena state={state} game={state.room.game} player={player} drafts={drafts} spyText={spyText} opponentMask={opponentMask} live={live} offset={offset} send={send} />
      )}
    </main>
  );
}
