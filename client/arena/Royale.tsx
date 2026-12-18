import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { RoyaleReel } from "./TurnWheel";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InputGroupAddon } from "@/components/ui/input-group";
import type { Command } from "../../shared/messages";
import { maxPlayers, minPlayers, royaleRounds, royaleRules, type RoyaleState } from "../../shared/royale";
import { maxPromptLength, wordCount } from "../../shared/wheel";
import { sandboxDocument } from "../../shared/preview";
import { useAutoSubmit, useNow } from "./use-turn-clock";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputBody, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { WebPreview, WebPreviewBody } from "@/components/ai-elements/web-preview";
import { MatchBanner } from "@/components/match-banner";
import { PlayerCard } from "@/components/player-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Maximize2, Minimize2, Star, Target, Timer, Trophy } from "lucide-react";

type Props = { state: RoyaleState; send: (command: Command) => void };

function Waiting({ state, send, copied, onCopy }: Props & { copied: boolean; onCopy: () => void }) {
  const { players, code, me } = state;
  const host = players[0].id === me;
  const ready = players.length >= minPlayers && players.every((p) => !p.offline && (p.id === me || p.ready));
  return (
    <Card className="m-auto w-full max-w-3xl">
      <CardHeader>
        <CardTitle>Battle Royale · {code} · {players.length}/{maxPlayers}</CardTitle>
        <CardDescription>Ab {minPlayers} Personen kann {players[0].name} starten, sobald alle Gäste bereit sind.</CardDescription>
        <CardAction><Button variant="outline" onClick={onCopy}>{copied ? "Kopiert" : "Code kopieren"}</Button></CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-2 gap-2">
          {players.map((p, index) => (
            <PlayerCard key={p.id} name={p.name + (p.id === me ? " (Sie)" : "")}
              status={p.offline ? "offline" : p.ready || !index ? "online" : "away"}
              statusLabel={p.offline ? "Platz reserviert" : !index ? "Host" : p.ready ? "Bereit" : "Warten"} />
          ))}
        </div>
        {host ? <Button disabled={!ready} onClick={() => send({ type: "start" })}>Battle Royale starten</Button>
          : me !== "viewer" && <Button disabled={players.find((p) => p.id === me)?.ready} onClick={() => send({ type: "ready" })}>Bereit</Button>}
      </CardContent>
    </Card>
  );
}

function Workshop({ state, send, live, offset }: Props & { live: boolean; offset: number }) {
  const { me, phase, chat, draft, preview, deadline } = state;
  const [input, setInput] = useState<{ deadline: number; text: string }>();
  const prompt = input && input.deadline === deadline ? input.text : "";
  const open = phase === "prompt" && me !== "viewer" && !chat[0]?.prompt;
  useAutoSubmit(prompt, open ? deadline : undefined, deadline, offset, send);
  const html = draft?.html ?? preview;
  return (
    <>
      {me === "viewer" ? (
        <Card className="m-auto"><CardHeader><CardTitle>Die Builds bleiben bis zur Präsentation geheim.</CardTitle></CardHeader></Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[2fr_1fr] grid-rows-1 gap-4">
          <WebPreview data-crit-surface>
            <WebPreviewBody title="Eigene Vorschau" srcDoc={html ? sandboxDocument(html, !!draft?.html) : ""} referrerPolicy="no-referrer" />
          </WebPreview>
          <div className="flex min-h-0 flex-col gap-3">
            <Conversation data-crit-surface className="min-h-0 flex-1 rounded-lg border" aria-label="Eigener Chat" initial="instant" resize="instant">
              <ConversationContent>
                {chat.length === 1 && !chat[0].prompt && <ConversationEmptyState title="Privater Chat" description="Nur Ihre Prompts gehen an Ihren Agenten." />}
                {chat.map((entry, i) => {
                  const current = i === chat.length - 1;
                  if (current && !entry.prompt && phase === "prompt") return null;
                  const reply = entry.agentReply ?? (current ? draft?.reply : undefined);
                  return (
                    <div key={i} className="grid gap-2">
                      <Message from="user"><MessageContent><p className="wrap-anywhere whitespace-pre-wrap">{entry.prompt ?? "Keine Abgabe"}</p></MessageContent></Message>
                      {reply && <Message from="assistant"><MessageContent><MessageResponse skipHtml>{reply}</MessageResponse></MessageContent></Message>}
                    </div>
                  );
                })}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
            {open && deadline !== undefined ? (
              <div className="composer-pill grid gap-1">
                <CardDescription className="px-3">{wordCount(prompt)} Wörter · {[...prompt.trim()].length} Zeichen · Automatische Abgabe</CardDescription>
                <PromptInput key={deadline} onSubmit={({ text }) => {
                  if (text.trim()) send({ type: "prompt", deadline, text: text.trim() });
                }}>
                  <PromptInputBody>
                    <PromptInputTextarea aria-label="Ihr Prompt" className="min-h-16 py-4 pl-5" value={prompt} maxLength={maxPromptLength}
                      onChange={(e) => setInput({ deadline, text: e.target.value })}
                      placeholder={live ? "Was soll Ihr Agent bauen?" : "Demo · Dunkelmodus, große Schrift, Animation, Neustart"} />
                  </PromptInputBody>
                  <InputGroupAddon align="inline-end" className="self-end pr-3 pb-3">
                    <PromptInputSubmit className="size-9" disabled={!prompt.trim()} aria-label="Prompt senden" />
                  </InputGroupAddon>
                </PromptInput>
              </div>
            ) : (
              <Shimmer>{phase === "building" ? "Die Agenten arbeiten …" : "Warten auf die weiteren Abgaben …"}</Shimmer>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const label = (index: number) => "Build " + String.fromCharCode(65 + index);
const signed = (n: number) => n < 0 ? "− " + Math.abs(n) : "+ " + n;
const toggle = (list: number[], i: number) => list.includes(i) ? list.filter((n) => n !== i) : [...list, i];

// Give every sandbox a usable desktop viewport even in a five-column ballot.
function Preview({ html, index }: RoyaleState["builds"][number]) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width && contentRect.height) setScale(Math.min(1, contentRect.width / 640, contentRect.height / 400));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="min-h-0 flex-1 overflow-hidden">
      <WebPreview data-crit-surface style={{ width: 100 / scale + "%", height: 100 / scale + "%", transformOrigin: "top left", transform: "scale(" + scale + ")" }}>
        <WebPreviewBody title={label(index)} srcDoc={sandboxDocument(html)} referrerPolicy="no-referrer" />
      </WebPreview>
    </div>
  );
}

function Gallery({ state, send }: Props) {
  const { me, phase, builds, ownBuild, players, deadline, voteLimit, voted } = state;
  const [favorites, setFavorites] = useState<number[]>([]);
  const [expanded, setExpanded] = useState<number>();
  const [choices, setChoices] = useState<number[]>([]);
  const player = players.find((p) => p.id === me);
  if (phase === "showcase") {
    const [active] = builds;
    return (
      <>
        <Preview key={active.index} {...active} />
        <div className="flex items-center justify-between gap-2">
          <Badge>{label(active.index)} · {active.index + 1}/{state.buildCount}</Badge>
          {player && <>
            {active.index === ownBuild ? <Badge variant="outline">Eigener Build</Badge> :
              <Button variant="outline" aria-pressed={favorites.includes(active.index)} onClick={() => setFavorites(toggle(favorites, active.index))}>
                <Star />{favorites.includes(active.index) ? "Gemerkt" : "Merken"}
              </Button>}
            <Button disabled={player.ready} onClick={() => send({ type: "skip", deadline: deadline! })}>
              {player.ready ? "Warten auf die Gruppe" : "Weiter"}
            </Button>
          </>}
        </div>
      </>
    );
  }
  const count = expanded === undefined ? builds.length : 1;
  const columns = count <= 3 ? count : Math.ceil(count / 2);
  return (
    <>
      <div className="flex items-center gap-3">
        <CardTitle>{phase === "runoff" ? "Finale Stichwahl" : "Geheime Abstimmung"}</CardTitle>
        <CardDescription>{!player ? "Die Gruppe stimmt ab." : voted ? "Warten auf die Gruppe …"
          : voteLimit === 1 ? "Einen Favoriten auswählen." : voteLimit + " verschiedene Favoriten auswählen."}</CardDescription>
        {player && <Button className="ml-auto" disabled={voted || choices.length !== voteLimit}
          onClick={() => send({ type: "vote", choices, deadline: deadline! })}>
          {voted ? "Abgeschlossen" : "Abstimmen · " + choices.length + "/" + voteLimit}
        </Button>}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr gap-3" style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}>
        {builds.map((build) => {
          const { index } = build;
          const selected = choices.includes(index);
          const own = index === ownBuild;
          return (
            <Card key={index} className={expanded !== undefined && expanded !== index ? "hidden" : "min-h-0 min-w-0 gap-2 p-2"}>
              <div className="flex items-center gap-1">
                <Badge variant={selected ? "default" : "outline"}>{favorites.includes(index) && <Star />}{label(index)}</Badge>
                {build.taskTitle && <CardDescription className="truncate">{build.taskTitle}</CardDescription>}
                <Button className="ml-auto" variant="ghost" size="icon-sm"
                  aria-label={expanded === undefined ? label(index) + " vergrößern" : "Alle anzeigen"}
                  onClick={() => setExpanded(expanded === undefined ? index : undefined)}>
                  {expanded === undefined ? <Maximize2 /> : <Minimize2 />}
                </Button>
              </div>
              <Preview {...build} />
              {player && <Button size="sm" variant={selected ? "default" : "outline"}
                disabled={voted || own || (choices.length >= voteLimit && !selected)}
                aria-pressed={selected} onClick={() => setChoices(toggle(choices, index))}>
                {own ? "Eigener Build" : selected ? <><Check />Gewählt</> : "Wählen"}
              </Button>}
            </Card>
          );
        })}
      </div>
    </>
  );
}

function Results({ state, send }: Props) {
  const { players, me, phase, champion, builds } = state;
  const rows = state.results!;
  const finished = phase === "finished";
  const player = players.find((p) => p.id === me);
  const victor = rows.find((row) => row.id === champion);
  const [selected, setSelected] = useState<number>();
  const active = builds.find((b) => b.index === selected)
    ?? builds.find((b) => b.index === (finished ? victor?.index : rows.find((r) => r.winningPrompt)?.index)) ?? builds[0];
  const result = rows.find((row) => row.index !== undefined && row.index === active?.index);
  const title = finished ? victor ? victor.name + " gewinnt das Spiel" : "Keine Wertung" : "Runde " + state.round + " abgeschlossen";
  return (
    <>
      {finished && <MatchBanner open tone={!player || !victor ? "neutral" : champion === me ? "victory" : "defeat"}
        title={title} subtitle={victor ? victor.points + " Punkte" + (state.byLot ? " · Losentscheid" : victor.runoff !== undefined ? " · Stichwahl gewonnen" : "") : "Kein spielbarer Build"} />}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(32rem,42%)] grid-rows-1 gap-4">
        <div className="flex min-h-0 flex-col gap-3">
          {active ? <Preview key={active.index} {...active} /> : <Card><CardHeader><CardTitle>Keine spielbare Version</CardTitle></CardHeader></Card>}
          {result && <CardDescription className="max-h-24 overflow-y-auto wrap-anywhere">
            <b>{label(active.index)} · {result.name}</b>{result.winningPrompt && " · Siegerprompt · " + result.winningPrompt}
          </CardDescription>}
        </div>
        <Card className="min-h-0 gap-3 overflow-y-auto p-4">
          <CardTitle>{finished ? "Endstand" : title}</CardTitle>
          <CardDescription>Stimmen + Sonderregel = Rundenpunkte · Gesamt nach Runde {state.round}</CardDescription>
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <Button size="sm" variant={active && row.index === active.index ? "default" : "outline"} className="w-20"
                disabled={row.index === undefined} onClick={() => setSelected(row.index)}>
                {row.index === undefined ? "–" : label(row.index)}
              </Button>
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate">{row.name}{row.id === me && " (Sie)"}</CardTitle>
                <CardDescription className="truncate" title={row.detail}>{row.votes} {signed(row.bonus)} = {row.votes + row.bonus}
                  {row.detail && " · " + row.detail}{row.runoff !== undefined && " · Stichwahl " + row.runoff}</CardDescription>
              </div>
              <Badge variant={row.id === champion ? "default" : "secondary"}>{row.id === champion && <Trophy />}{row.points} Pkt.</Badge>
            </div>
          ))}
        </Card>
      </div>
      <div className="flex items-center justify-between">
        <CardDescription>{finished ? "Alle fünf Runden gespielt" : "Nächste Runde nach Ablauf der Zeit oder sobald alle bereit sind"}</CardDescription>
        {player && <Button disabled={player.ready || players.length < minPlayers} onClick={() => send({ type: "ready" })}>
          {player.ready ? "Warten auf die Gruppe" : finished ? "Revanche" : "Bereit"}
        </Button>}
      </div>
    </>
  );
}

export function Royale({ state, send, live, offset, copied, onCopy, menu }: Props & {
  live: boolean; offset: number; copied: boolean; onCopy: () => void; menu?: ReactNode;
}) {
  const now = Math.max(state.now, useNow() + offset);
  const { phase, task, round, deadline, wheel } = state;
  if (phase === "lobby") return <Waiting state={state} send={send} copied={copied} onCopy={onCopy} />;
  const spinning = wheel && now < wheel.opensAt;
  const workshop = phase === "prompt" || phase === "building";
  const runoff = phase === "runoff";
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      {spinning && (
        <Dialog open>
          <DialogContent showCloseButton={false} className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Runde {round} startet · {task?.title}</DialogTitle>
              <DialogDescription>{task?.description}</DialogDescription>
            </DialogHeader>
            <RoyaleReel wheel={wheel} round={round} now={now} offset={offset} />
          </DialogContent>
        </Dialog>
      )}
      <Card className="gap-2 px-4 py-3">
        <div className="flex items-center gap-3">
          <Badge variant="secondary">Runde {round}/{royaleRounds}</Badge>
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 text-xl"><Target className="size-5" />{runoff ? "Gleichstand an der Spitze" : task?.title}</CardTitle>
            <CardDescription>{runoff ? "Eine Stimme entscheidet zwischen den letzten spielbaren Builds der Führenden." : task?.description}</CardDescription>
          </div>
          {!spinning && wheel && !runoff && (
            <div className="max-w-sm">
              <Badge variant="outline">{wheel.rule}</Badge>
              <CardDescription>{royaleRules[wheel.rule]}</CardDescription>
            </div>
          )}
          {!spinning && deadline !== undefined && <Badge><Timer />{Math.max(0, Math.ceil((deadline - now) / 1000))} s</Badge>}
          {menu}
        </div>
        {!state.results && <div className="flex flex-wrap gap-1">
          {state.players.map((p) => (
            <Badge key={p.id} variant={p.id === state.me ? "default" : "outline"}>
              {p.name} · {p.points} Pkt.
              {p.offline ? " · Offline" : workshop && (p.building ? " · " + (p.id === state.me && state.draft?.progress || "Agent arbeitet")
                : p.submitted ? <Check /> : phase === "prompt" ? " · Schreibt" : " · Ausgesetzt")}
            </Badge>
          ))}
        </div>}
      </Card>
      {spinning ? null : workshop ? <Workshop state={state} send={send} live={live} offset={offset} />
        : state.results ? <Results state={state} send={send} />
        : <Gallery key={runoff ? "runoff" : "gallery"} state={state} send={send} />}
    </section>
  );
}
