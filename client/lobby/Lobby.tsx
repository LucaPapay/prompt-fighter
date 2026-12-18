import { useState } from "react";
import type { Command, LobbyRoom } from "../../shared/messages";
import { maxPlayers, minPlayers } from "../../shared/royale";
import { ArrowRight, BookOpen, Crown, Eye, Gamepad2, Plus, Radio, Swords, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ServerCard } from "@/components/server-card";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logo from "./prompt-fighter.svg";
import gamepad from "./gamepad.svg";
import "./lobby.css";

function locked(room: LobbyRoom) {
  return room.royale ? room.royale.started || room.royale.count >= maxPlayers : !!room.guest;
}

export function Lobby({ rooms, connected, live, turnSeconds, send }: {
  rooms: LobbyRoom[];
  connected: boolean;
  live: boolean;
  turnSeconds: number;
  send: (command: Command) => void;
}) {
  const [mode, setMode] = useState<"duel" | "royale">("duel");
  const [name, setName] = useState("");
  const invitation = new URLSearchParams(location.search).get("join")?.trim().toUpperCase();
  const [code, setCode] = useState(invitation ?? "");
  const joinCode = code.trim().toUpperCase();
  const target = rooms.find((room) => room.code === joinCode);
  const canPlay = connected && !!name.trim();

  function join(roomCode: string) {
    send({ type: "join", name, code: roomCode });
  }

  const canJoin = canPlay && !!target && !locked(target);

  return (
    <div className="lobby">
      <h1 className="lobby-art">
        <img src={logo} alt="Prompt Fighter" width="1100" height="264" draggable={false} />
      </h1>
      <div className="grid grid-cols-[minmax(24rem,4fr)_minmax(30rem,5fr)] gap-6">
        <Card className="gap-5">
          <CardHeader>
            <CardTitle><Gamepad2 /> Neues Spiel</CardTitle>
            <CardAction>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm"><BookOpen /> Spielregeln</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>So funktioniert Prompt Fighter</DialogTitle>
                    <DialogDescription>Alle bekommen dieselbe Aufgabe und {turnSeconds} Sekunden für einen einzigen Prompt. Die KI kennt nur den Prompt und baut daraus eine spielbare App.</DialogDescription>
                  </DialogHeader>
                  <CardTitle>Duell</CardTitle>
                  <CardDescription>Wer zuerst drei Runden gewinnt, gewinnt das Duell. Beide erhalten ein zufälliges Startitem. Das Rad zeigt eine Challenge um ein Item oder einen violetten Effekt für beide ohne Gewinn.</CardDescription>
                  {live && <CardDescription>Die Jury bewertet die Prompts und beide fertigen Lösungen.</CardDescription>}
                  <CardTitle>Battle Royale</CardTitle>
                  <CardDescription>{minPlayers}–{maxPlayers} Personen spielen dieselbe Aufgabe. Jede Stimme zählt einen Punkt. Das Rad bestimmt den Bonus oder Abzug. Nach fünf Runden gewinnt die höchste Gesamtpunktzahl. Bei Gleichstand gibt es eine Stichwahl.</CardDescription>
                </DialogContent>
              </Dialog>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <div className="grid gap-2">
              <Label htmlFor="name">Spielername</Label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
                <Input id="name" className="pl-11" placeholder="Name eingeben" value={name}
                  onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
              </div>
            </div>
            <fieldset className="grid min-w-0 grid-cols-2 gap-3">
              <legend className="mb-2">Spielmodus</legend>
              <Button variant="outline" aria-pressed={mode === "duel"} className="mode-choice" onClick={() => setMode("duel")}>
                <Swords className="size-6" />
                <span>Duell<small>1 gegen 1</small></span>
              </Button>
              <Button variant="outline" aria-pressed={mode === "royale"} className="mode-choice" onClick={() => setMode("royale")}>
                <Crown className="size-6" />
                <span>Battle Royale<small>{minPlayers}–{maxPlayers} Spieler</small></span>
              </Button>
            </fieldset>
            <CardDescription className="text-center">
              {turnSeconds} Sekunden · 1 Prompt · {mode === "duel" ? "Best of Five" : "5 Runden mit Abstimmung"}
            </CardDescription>
            <Button className="create-room mt-auto" disabled={!canPlay} onClick={() => send({ type: "create", name, mode })}>
              <Plus className="size-5" strokeWidth={3} /> Raum erstellen
            </Button>
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-4">
          <CardHeader>
            <CardTitle><Radio /> Offene Räume <Badge variant="secondary">{rooms.length}</Badge></CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
            {rooms.length ? (
              <>
                <CardDescription>{canPlay ? "Mitspielen oder direkt zuschauen." : "Zum Mitspielen links den Namen eingeben. Zuschauen geht auch ohne."}</CardDescription>
                <div className="relative min-h-40 flex-1">
                  <div className="absolute inset-0 grid grid-cols-1 content-start gap-3 overflow-y-auto p-1 pb-2">
                    {rooms.map((room) => {
                      const { code, host, guest, royale } = room;
                      return (
                        <div key={code} className="flex min-w-0 items-center gap-2.5">
                          <ServerCard className="min-w-0 flex-1" name={guest ? `${host} gegen ${guest}` : host}
                            mode={royale ? `Battle Royale · ${code}${royale.started ? " · Läuft" : ""}` : `Duell · ${code}`}
                            status={locked(room) ? "full" : "online"} players={royale?.count ?? (guest ? 2 : 1)} maxPlayers={royale ? maxPlayers : 2}
                            joinDisabled={!canPlay} onJoin={() => join(code)} />
                          <Button variant="outline" size="icon" className="size-11" title="Zuschauen" aria-label={`Zuschauen in Raum ${code}`}
                            disabled={!connected} onClick={() => send({ type: "watch", code })}><Eye className="size-5" /></Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="grid flex-1 place-content-center justify-items-center gap-1 text-center" role="status">
                <img src={gamepad} alt="" width="140" height="82" className="mb-1" />
                <p className="text-lg font-semibold">{connected ? "Die Arena ist noch leer" : "Verbindung wird hergestellt …"}</p>
                {connected && <CardDescription>Erstellen Sie den ersten Raum und laden Sie Freunde ein.</CardDescription>}
              </div>
            )}
            <form className="grid gap-2 border-t-2 border-dashed border-slate-200 pt-4"
              onSubmit={(e) => { e.preventDefault(); if (canJoin) join(joinCode); }}>
              <Label htmlFor="code">Mit Raumcode beitreten</Label>
              <div className="flex gap-3">
                <Input id="code" className="min-w-0 uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
                  value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="6 Zeichen" />
                <Button className="join-room" disabled={!canJoin}>Beitreten <ArrowRight /></Button>
                {target && <Button type="button" className="size-12" variant="outline" size="icon" title="Zuschauen"
                  aria-label={`Zuschauen über Raumcode ${joinCode}`} disabled={!connected} onClick={() => send({ type: "watch", code: joinCode })}><Eye /></Button>}
              </div>
              {connected && joinCode && !target && (joinCode.length >= 6 || invitation === joinCode) && (
                <CardDescription>Raum nicht gefunden oder bereits abgelaufen.</CardDescription>
              )}
              {target && <CardDescription>{locked(target) ? "Dieser Raum ist voll oder spielt bereits. Zuschauen ist weiterhin möglich."
                : !name.trim() ? "Zum Beitreten bitte links den Spielernamen eingeben." : `Raum von ${target.host}`}</CardDescription>}
            </form>
          </CardContent>
        </Card>
      </div>
      {connected && !live && <CardDescription className="mt-5 text-center">Lokale Demo mit Klickzähler und Schlüsselwörtern. Freie Prompts erfordern einen OpenAI-Schlüssel am Server.</CardDescription>}
    </div>
  );
}
