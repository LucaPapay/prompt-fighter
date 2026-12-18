import { useState } from "react";
import type { Command, LobbyRoom } from "../../shared/messages";
import { maxPlayers, minPlayers } from "../../shared/royale";
import { ButtonGroup } from "@/components/ui/button-group";
import { ServerCard } from "@/components/server-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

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

  return (
    <div className="m-auto grid w-full max-w-5xl grid-cols-[22rem_1fr] items-start gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Lobby</CardTitle>
          <ButtonGroup aria-label="Spielmodus">
            <Button aria-pressed={mode === "duel"} variant={mode === "duel" ? "default" : "outline"} onClick={() => setMode("duel")}>Duell</Button>
            <Button aria-pressed={mode === "royale"} variant={mode === "royale" ? "default" : "outline"} onClick={() => setMode("royale")}>Battle Royale</Button>
          </ButtonGroup>
          <CardDescription>Best of Five · Wer zuerst drei Runden gewinnt, gewinnt das Spiel. Pro Aufgabe gibt es einen Prompt und {turnSeconds} Sekunden Zeit.</CardDescription>
          {mode === "royale" ? (
            <CardDescription>{minPlayers}–{maxPlayers} Personen spielen dieselbe Aufgabe. Alle testen die anonymen Ergebnisse und stimmen ab. Nach fünf Runden gewinnt die höchste Punktzahl, bei Gleichstand teilen sich die Führenden den Sieg.</CardDescription>
          ) : <>
            <CardDescription>Beide erhalten ein zufälliges Startitem. Das Rad zeigt eine Challenge um ein Item oder einen violetten Effekt für beide ohne Gewinn.</CardDescription>
            {live && <CardDescription>Die Jury bewertet die Prompts und beide fertigen Lösungen.</CardDescription>}
          </>}
        </CardHeader>
        <CardContent className="grid gap-4">
          <Label htmlFor="name">Spielername</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
          <Button disabled={!canPlay} onClick={() => send({ type: "create", name, mode })}>Raum erstellen</Button>
          <Separator />
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); join(joinCode); }}>
            <Label htmlFor="code">Raumcode</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="Sechs Zeichen" />
            {connected && joinCode && !target && (joinCode.length >= 6 || invitation === joinCode) && (
              <CardDescription>Raum nicht gefunden oder bereits abgelaufen.</CardDescription>
            )}
            {target && locked(target) && <CardDescription>Dieser Raum ist voll oder spielt bereits. Zuschauen ist weiterhin möglich.</CardDescription>}
            <Button variant="outline" disabled={!canPlay || !target || locked(target)}>Raum beitreten</Button>
            {target && <Button type="button" variant="secondary" onClick={() => send({ type: "watch", code: joinCode })}>
              Zuschauen
            </Button>}
          </form>
          {!live && <CardDescription>Die lokale Demo nutzt einen Klickzähler und Schlüsselwörter. Freie Prompts erfordern einen OpenAI-Schlüssel am Server.</CardDescription>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Räume</CardTitle>
          <CardDescription>Zum Mitspielen bitte einen Spielernamen eingeben. Zuschauen ist ohne Namen möglich.</CardDescription>
        </CardHeader>
        <CardContent className="grid max-h-[60vh] gap-4 overflow-y-auto">
          {!rooms.length && (
            <CardDescription>{connected ? "Derzeit sind keine Räume offen." : "Verbindung wird hergestellt …"}</CardDescription>
          )}
          {rooms.map((room) => {
            const { code, host, guest, royale } = room;
            return (
              <div key={code} className="flex items-center gap-2">
                <ServerCard className="flex-1" name={guest ? `${host} gegen ${guest}` : host} mode={royale ? `Battle Royale · ${code}${royale.started ? " · Läuft" : ""}` : `Duell · ${code}`}
                  status={locked(room) ? "full" : "online"} players={royale?.count ?? (guest ? 2 : 1)} maxPlayers={royale ? maxPlayers : 2}
                  joinDisabled={!canPlay} onJoin={() => join(code)} />
                <Button variant="outline" aria-label={`Zuschauen in Raum ${code}`} onClick={() => send({ type: "watch", code })}>
                  Zuschauen
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
