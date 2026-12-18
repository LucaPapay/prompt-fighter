import { useState } from "react";
import type { Command, LobbyRoom } from "../../shared/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

export function Lobby({ rooms, connected, live, turnSeconds, send }: {
  rooms: LobbyRoom[];
  connected: boolean;
  live: boolean;
  turnSeconds: number;
  send: (command: Command) => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const joinCode = code.trim().toUpperCase();
  const canPlay = connected && !!name.trim();

  function join(roomCode: string) {
    send({ type: "join", name, code: roomCode });
  }

  return (
    <div className="m-auto grid w-full max-w-5xl grid-cols-[22rem_1fr] items-start gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Lobby</CardTitle>
          <CardDescription>Wer zuerst zwei Runden gewinnt, gewinnt das Duell. Jede Runde hat drei Züge mit je {turnSeconds} Sekunden.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Label htmlFor="name">Spielername</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
          <Button disabled={!canPlay} onClick={() => send({ type: "create", name })}>Raum erstellen</Button>
          <Separator />
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); join(joinCode); }}>
            <Label htmlFor="code">Raumcode</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="Sechs Zeichen" />
            <Button variant="outline" disabled={!canPlay || joinCode.length !== 6}>Raum beitreten</Button>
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
          {rooms.map(({ code, host, guest }) => (
            <div key={code} className="flex items-center gap-2">
              <div className="mr-auto grid min-w-0 gap-1">
                <Label className="wrap-anywhere">{guest ? `${host} gegen ${guest}` : host}</Label>
                <CardDescription>{code} · {guest ? "Voll" : "Ein Platz frei"}</CardDescription>
              </div>
              {!guest && (
                <Button aria-label={`Raum ${code} beitreten`} disabled={!canPlay} onClick={() => join(code)}>Beitreten</Button>
              )}
              <Button variant="outline" aria-label={`Zuschauen in Raum ${code}`} onClick={() => send({ type: "watch", code })}>
                Zuschauen
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
