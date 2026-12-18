import { useState } from "react";
import type { Command } from "../../shared/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

export function Lobby({ connected, live, turnSeconds, send }: {
  connected: boolean;
  live: boolean;
  turnSeconds: number;
  send: (command: Command) => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const joinCode = code.trim().toUpperCase();

  return (
    <Card className="m-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Lobby</CardTitle>
        <CardDescription>Wer zuerst zwei Runden gewinnt, gewinnt das Duell. Jede Runde hat drei Züge mit je {turnSeconds} Sekunden.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Label htmlFor="name">Spielername</Label>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
        <Button disabled={!connected || !name.trim()} onClick={() => send({ type: "create", name })}>Raum erstellen</Button>
        <Separator />
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send({ type: "join", name, code: joinCode }); }}>
          <Label htmlFor="code">Raumcode</Label>
          <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="Sechs Zeichen" />
          <Button variant="outline" disabled={!connected || !name.trim() || joinCode.length !== 6}>Raum beitreten</Button>
        </form>
        {!live && <CardDescription>Die lokale Demo nutzt feste Beispiele und Schlüsselwörter. Freie Prompts erfordern einen OpenAI-Schlüssel am Server.</CardDescription>}
      </CardContent>
    </Card>
  );
}
