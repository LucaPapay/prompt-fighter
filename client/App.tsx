import { useEffect, useState } from "react";
import type { Side } from "../shared/game";
import { Royale } from "./arena/Royale";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Ellipsis, Eye, LogOut } from "lucide-react";

export function App() {
  const { state, royale, rooms, games, replay, historyError, drafts, spyText, opponentMask, live, turnSeconds, connected, error, setError, offset, send } = useConnection();
  const [copied, setCopied] = useState<"code" | "watch" | "join">();
  const room = state?.room;
  const code = royale?.code ?? room?.code;
  const viewing = royale?.me === "viewer" || state?.side === "viewer";
  // Battle Royale gets its own CritUI theme. Set on <body> so portals (tooltips, toasts) follow.
  const inRoyale = !!royale;
  useEffect(() => {
    document.body.dataset.style = inRoyale ? "storm" : "brick";
  }, [inRoyale]);
  const player = (side: Side) => room?.players[side === "A" ? 0 : 1];
  // A running duel needs every pixel. The header comes back once it is over.
  const inDuel = !royale && !!room?.game && room.game.status !== "finished";
  const status = (
    <>
      {!connected && <OnlineStatusBadge status="away" label="Verbinden …" />}
      {viewing && <Badge variant="outline">Zuschauermodus</Badge>}
      {state?.offline.map((side) => <Badge key={side} variant="secondary">{player(side)?.name} · Platz reserviert</Badge>)}
    </>
  );

  useEffect(() => setCopied(undefined), [code]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(undefined), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(mode: "code" | "join" | "watch") {
    if (!code) return;
    const text = mode === "code" ? code : invitation(code, mode);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(mode);
    } catch {
      setError(`Bitte manuell kopieren – ${text}`);
    }
  }

  return (
    <main inert={!connected && !!code} className="flex h-dvh flex-col gap-4 p-4">
      {!inDuel && <><header className="flex items-center gap-3">
        <Label>Prompt Fighter</Label>
        {status}
        <div className="ml-auto flex items-center gap-2">
          {connected && !royale && (!room?.game || room.game.status === "finished") && (
            <GameHistory games={games} replay={replay} error={historyError} send={send} />
          )}
          {!viewing && (royale ? royale.phase === "lobby" : room && !room.players[1]) && (
            <Button variant="outline" onClick={() => copy("join")}>{copied === "join" ? "Kopiert" : "Einladungslink kopieren"}</Button>
          )}
          {code && <Button variant="outline" onClick={() => copy("watch")}>
            {copied === "watch" ? "Kopiert" : "Zuschauerlink kopieren"}
          </Button>}
          {code && <Button variant="ghost" disabled={!connected} onClick={() => send({ type: "leave" })}>Verlassen</Button>}
          {!code && <Button variant="outline" asChild><a href="/bluff">Echt KI? spielen</a></Button>}
        </div>
      </header>
      <Separator /></>}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {royale ? (
        <Royale state={royale} live={live} send={send} offset={offset} copied={copied === "code"} onCopy={() => copy("code")} />
      ) : !state ? (
        <Lobby rooms={rooms} connected={connected} live={live} turnSeconds={turnSeconds} send={send} />
      ) : !state.room.game ? (
        <WaitingRoom room={state.room} me={state.side} player={player} send={send} copied={copied === "code"} onCopy={() => copy("code")} />
      ) : (
        <Arena state={state} game={state.room.game} player={player} drafts={drafts} spyText={spyText} opponentMask={opponentMask} live={live} offset={offset} send={send}
          menu={<>
            {status}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Menü"><Ellipsis /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => copy("watch")}><Eye />Zuschauerlink kopieren</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" disabled={!connected} onSelect={() => send({ type: "leave" })}>
                  <LogOut />{viewing ? "Zuschauen beenden" : "Duell verlassen"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>} />
      )}
    </main>
  );
}
