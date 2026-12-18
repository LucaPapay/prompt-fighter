import { useEffect, useState } from "react";
import { Check, Hourglass } from "lucide-react";
import { bluffRounds, countWords, maxWords, points, revealMs, voteMs, writeMs, type BluffState } from "../../shared/bluff";
import { useBluff } from "./use-bluff";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { CooldownIndicator } from "@/components/cooldown-indicator";
import { Leaderboard } from "@/components/leaderboard";
import { OnlineStatusBadge } from "@/components/online-status-badge";
import { ServerCard } from "@/components/server-card";
import { StatBar } from "@/components/stat-bar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

type Send = ReturnType<typeof useBluff>["send"];
const phaseMs = { writing: writeMs, voting: voteMs, reveal: revealMs } as const;

function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(clock);
  }, []);
  return now;
}

/** "Echt KI?": fake the AI's answer, then find the real one. */
export function BluffApp() {
  const { state, rooms, live, connected, error, offset, send } = useBluff();
  const now = useNow();

  return (
    <main inert={!connected && !!state} className="flex h-dvh flex-col gap-4 p-4">
      <header className="flex items-center gap-3">
        <Label>Echt KI?</Label>
        {!connected && <OnlineStatusBadge status="away" label="Verbinden …" />}
        {state && <Badge variant="outline">Raum {state.code}</Badge>}
        {!live && connected && <Badge variant="secondary">Demo ohne API-Key</Badge>}
        <div className="ml-auto flex items-center gap-2">
          {!state && <Button variant="outline" asChild><a href="/">Zum Duell</a></Button>}
          {state && <Button variant="ghost" disabled={!connected} onClick={() => send({ type: "leave" })}>Verlassen</Button>}
        </div>
      </header>
      <Separator />
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {!state ? <BluffLobby rooms={rooms} connected={connected} send={send} />
        : <BluffRoom state={state} now={now + offset} send={send} />}
    </main>
  );
}

function BluffLobby({ rooms, connected, send }: {
  rooms: ReturnType<typeof useBluff>["rooms"];
  connected: boolean;
  send: Send;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const canPlay = connected && !!name.trim();
  return (
    <div className="m-auto grid w-full max-w-5xl grid-cols-[22rem_1fr] items-start gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Echt KI?</CardTitle>
          <CardDescription>
            Die KI bekommt eine Frage, oft mit einer Rolle wie Pirat oder Oma. Alle schreiben eine Antwort, die nach der KI klingt.
            Dann sucht jeder die echte KI-Antwort.
          </CardDescription>
          <CardDescription>
            Echte Antwort gefunden: +{points.truth}. Jemand fällt auf deine Antwort rein: +{points.fooled}. KI-Köder erwischt: {points.decoy}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Label htmlFor="bluff-name">Spielername</Label>
          <Input id="bluff-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
          <Button disabled={!canPlay} onClick={() => send({ type: "create", name })}>Raum erstellen</Button>
          <CardDescription>Allein testen: Raum erstellen und gleich starten. KI-Köder füllen die Auswahl auf.</CardDescription>
          <Separator />
          <Label htmlFor="bluff-code">Raumcode</Label>
          <div className="flex gap-2">
            <Input id="bluff-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} />
            <Button variant="outline" disabled={!canPlay || !code.trim()} onClick={() => send({ type: "join", name, code })}>Beitreten</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Offene Räume</CardTitle>
          <CardDescription>{rooms.length ? "Bis zu acht Spieler pro Raum." : "Noch keine offenen Räume."}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {rooms.map((room) => (
            <ServerCard key={room.code} name={`${room.host} · ${room.code}`} status="online" players={room.players} maxPlayers={8}
              mode="Echt KI?" joinDisabled={!canPlay} onJoin={() => send({ type: "join", name, code: room.code })} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function BluffRoom({ state, now, send }: { state: BluffState; now: number; send: Send }) {
  const host = state.hostId === state.you;
  const name = (id: string) => state.players.find((player) => player.id === id)?.name ?? "?";
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  const timed = state.phase === "writing" || state.phase === "voting" || state.phase === "reveal";

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[1fr_18rem] gap-4">
      <section className="flex min-h-0 flex-col gap-4 overflow-y-auto">
        {state.question && (
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardDescription>
                {state.question.persona ? <Badge>{state.question.persona.emoji} Die KI als {state.question.persona.name}</Badge> : <Badge variant="outline">Die KI ohne Rolle</Badge>}
                {" "}wurde gefragt:
              </CardDescription>
              <CardTitle className="text-xl">„{state.question.prompt}“</CardTitle>
              <CardAction className="flex items-center gap-2">
                <Badge variant="secondary">Frage {state.round}/{state.rounds}</Badge>
                {timed && state.deadline && (
                  <CooldownIndicator className="size-10 rounded-full" label="Restzeit" showValue={false} sweep="elapsed" sweepClassName="bg-primary"
                    remaining={Math.max(0, (state.deadline - now) / 1000)} duration={phaseMs[state.phase as keyof typeof phaseMs] / 1000}>
                    <Hourglass />
                  </CooldownIndicator>
                )}
              </CardAction>
            </CardHeader>
          </Card>
        )}

        {state.phase === "lobby" && <Waiting state={state} host={host} send={send} />}
        {state.phase === "writing" && <Writing key={state.round} state={state} send={send} />}
        {state.phase === "voting" && <Voting state={state} send={send} />}
        {state.phase === "reveal" && state.reveal && (
          <Reveal state={state} host={host} name={name} send={send} />
        )}
        {state.phase === "final" && (
          <Card>
            <CardHeader>
              <CardTitle>{ranked[0]?.name} gewinnt!</CardTitle>
              <CardDescription>Nach {bluffRounds} Fragen.</CardDescription>
              {host && <CardAction><Button onClick={() => send({ type: "start" })}>Nochmal spielen</Button></CardAction>}
            </CardHeader>
          </Card>
        )}
      </section>

      <aside className="grid content-start gap-2">
        <Leaderboard caption="Punkte" valueLabel="Punkte" locale="de-DE" player={name(state.you)}
          entries={ranked.map((player, index) => ({ id: player.id, rank: index + 1, name: player.name, value: player.score }))} />
        {state.players.map((player) => (
          <div key={player.id} className="flex items-center gap-2 text-sm">
            <OnlineStatusBadge status={player.connected ? "online" : "offline"} label={player.name} />
            {player.id === state.hostId && <Badge variant="outline">Host</Badge>}
            {player.done && <Check className="size-4" aria-label="fertig" />}
            {state.reveal?.gains[player.id] !== undefined && (
              <Badge variant={state.reveal.gains[player.id] < 0 ? "destructive" : "default"} className="ml-auto">
                {state.reveal.gains[player.id] > 0 ? "+" : ""}{state.reveal.gains[player.id]}
              </Badge>
            )}
          </div>
        ))}
      </aside>
    </div>
  );
}

function Waiting({ state, host, send }: { state: BluffState; host: boolean; send: Send }) {
  return (
    <Card className="m-auto w-full max-w-lg">
      <CardHeader>
        <CardTitle>Warten auf Mitspieler</CardTitle>
        <CardDescription>Raumcode {state.code}. {state.players.length} von 8 Plätzen belegt.</CardDescription>
      </CardHeader>
      <CardFooter>
        {host ? <Button onClick={() => send({ type: "start" })}>{state.players.length === 1 ? "Allein starten" : "Starten"}</Button>
          : <CardDescription>Der Host startet das Spiel.</CardDescription>}
      </CardFooter>
    </Card>
  );
}

function Writing({ state, send }: { state: BluffState; send: Send }) {
  const [text, setText] = useState(state.answer ?? "");
  const words = countWords(text);
  const valid = !!text.trim() && words <= maxWords;
  if (state.waiting) return <Shimmer>Die KI schreibt noch …</Shimmer>;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Was hat die KI geantwortet?</CardTitle>
        <CardDescription>Schreib eine Antwort, die nach der KI klingt. Die anderen sollen sie für echt halten.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); if (valid) send({ type: "answer", text }); }}>
          <Input autoFocus aria-label="Deine Antwort" value={text} onChange={(e) => setText(e.target.value)} maxLength={120}
            placeholder="Klingt wie die KI …" />
          <div className="flex items-center gap-3">
            <StatBar className="w-48" label="Wörter" value={words} max={maxWords} tone={words > maxWords ? "destructive" : "primary"} locale="de-DE" />
            {state.answer && <Badge variant="secondary">Abgegeben · Ändern bis alle fertig sind</Badge>}
            <Button className="ml-auto" disabled={!valid || text.trim() === state.answer}>Abgeben</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Voting({ state, send }: { state: BluffState; send: Send }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Welche Antwort ist echt?</CardTitle>
        <CardDescription>Alle Antworten sind gleich formatiert. Finde die echte KI-Antwort.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {state.options?.map((option) => {
          const own = option.id === state.mine;
          return (
            <Button key={option.id} variant={state.vote === option.id ? "default" : "outline"} disabled={own}
              className="h-auto justify-start py-3 text-left whitespace-normal" onClick={() => send({ type: "vote", option: option.id })}>
              {option.text}{own && <Badge variant="secondary" className="ml-auto">Deine Antwort</Badge>}
            </Button>
          );
        })}
      </CardContent>
    </Card>
  );
}

const initials = (name: string) => name.trim().slice(0, 2).toUpperCase();

/** One card per answer: who wrote it, and a head for everyone who picked it. Truth first. */
function Reveal({ state, host, name, send }: { state: BluffState; host: boolean; name: (id: string) => string; send: Send }) {
  const options = [...state.reveal!.options]
    .sort((a, b) => (a.kind === "truth" ? -1 : b.kind === "truth" ? 1 : b.voters.length - a.voters.length));
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <CardTitle>Auflösung</CardTitle>
        {host && <Button onClick={() => send({ type: "next" })}>{state.round < bluffRounds ? "Weiter" : "Zum Ergebnis"}</Button>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {options.map((option) => (
          <Card key={option.id} className={option.kind === "truth" ? "border-primary" : undefined}>
            <CardHeader>
              <CardDescription>
                {option.kind === "truth" ? <Badge>Echte KI-Antwort</Badge>
                  : option.kind === "decoy" ? <Badge variant="destructive">KI-Köder</Badge>
                  : <Badge variant="secondary">{option.authors.includes(state.you) ? "Deine Fälschung" : `Fälschung von ${option.authors.map(name).join(" & ")}`}</Badge>}
              </CardDescription>
              <CardTitle className="text-lg">„{option.text}“</CardTitle>
            </CardHeader>
            <CardFooter className="mt-auto gap-2">
              {option.voters.length ? (
                <AvatarGroup>
                  {option.voters.map((voter) => (
                    <Avatar key={voter} title={name(voter)}>
                      <AvatarFallback>{initials(name(voter))}</AvatarFallback>
                    </Avatar>
                  ))}
                </AvatarGroup>
              ) : <CardDescription>Niemand gewählt</CardDescription>}
              {option.voters.length > 0 && (
                <CardDescription className="ml-auto">{option.voters.map(name).join(", ")}</CardDescription>
              )}
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
