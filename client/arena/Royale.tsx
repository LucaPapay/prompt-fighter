import { useState } from "react";
import { maxRounds } from "../../shared/game";
import type { Command } from "../../shared/messages";
import { maxPlayers, minPlayers, type RoyaleState } from "../../shared/royale";
import { maxPromptLength } from "../../shared/wheel";
import { sandboxDocument } from "../../shared/preview";
import { useAutoSubmit, useNow } from "./use-turn-clock";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { WebPreview, WebPreviewBody } from "@/components/ai-elements/web-preview";
import { MatchBanner } from "@/components/match-banner";
import { PlayerCard } from "@/components/player-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Star, Trophy } from "lucide-react";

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
  const { me, phase, players, chat, draft, preview, deadline } = state;
  const [input, setInput] = useState<{ deadline: number; text: string }>();
  const prompt = input && input.deadline === deadline ? input.text : "";
  const open = phase === "prompt" && me !== "viewer" && !chat.at(-1)?.prompt;
  useAutoSubmit(prompt, open ? deadline : undefined, deadline, offset, send);
  const html = draft?.html ?? preview;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {players.map((p) => (
          <Badge key={p.id} variant={p.id === me ? "default" : "secondary"}>
            {p.name} · {p.offline ? "Platz reserviert" : p.building ? (p.id === me && draft?.progress) || "Agent arbeitet" : phase === "prompt"
              ? p.submitted ? "Abgegeben" : "Schreibt" : p.submitted ? "Fertig" : "Ausgesetzt"}
          </Badge>
        ))}
      </div>
      {me === "viewer" ? (
        <Card className="m-auto"><CardHeader><CardTitle>Die Builds bleiben bis zur Präsentation geheim.</CardTitle></CardHeader></Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[2fr_1fr] grid-rows-1 gap-4">
          <WebPreview data-crit-surface>
            <WebPreviewBody title="Eigene Vorschau" srcDoc={html ? sandboxDocument(html, !!draft?.html) : ""} referrerPolicy="no-referrer" />
          </WebPreview>
          <Conversation data-crit-surface className="rounded-lg border" aria-label="Eigener Chat" initial="instant" resize="instant">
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
        </div>
      )}
      {open && deadline !== undefined ? (
        <PromptInput key={deadline} onSubmit={({ text }) => {
          if (text.trim()) send({ type: "prompt", deadline, text: text.trim() });
        }}>
          <PromptInputBody>
            <PromptInputTextarea aria-label="Ihr Prompt" value={prompt} maxLength={maxPromptLength}
              onChange={(e) => setInput({ deadline, text: e.target.value })}
              placeholder={live ? "Ihr Agent kennt die Aufgabe nicht. Was soll er bauen?" : "Demo · Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün"} />
          </PromptInputBody>
          <PromptInputFooter>
            <CardDescription>Ein Prompt pro Runde · Automatische Abgabe kurz vor Ablauf</CardDescription>
            <PromptInputSubmit disabled={!prompt.trim()} aria-label="Prompt senden" />
          </PromptInputFooter>
        </PromptInput>
      ) : (
        <Shimmer>{phase === "building" ? "Die Agenten arbeiten …" : "Warten auf die weiteren Abgaben …"}</Shimmer>
      )}
    </>
  );
}

const label = (index: number) => "Build " + String.fromCharCode(65 + index);

function Gallery({ state, send }: Props) {
  const { me, phase, builds, results, winner, ownBuild, players, deadline, voteLimit, voted } = state;
  const [favorites, setFavorites] = useState<number[]>([]);
  const [selected, setSelected] = useState<number>();
  const [choices, setChoices] = useState<number[]>([]);
  const player = players.find((p) => p.id === me);
  const showing = phase === "showcase";
  const active = builds.find((b) => b.index === selected) ?? builds.find((b) => b.index === winner) ?? builds[0];
  const winnerName = winner === undefined ? undefined : results?.[winner].author;
  const finished = phase === "finished";
  const champions = state.champions ?? [];
  const wonMatch = champions.some((p) => p.id === me);
  const overall = champions.length === 0 ? "Kein Rundensieg" : champions.length === 1
    ? champions[0].name + " gewinnt das Spiel" : "Geteilter Sieg · " + champions.map((p) => p.name).join(", ");
  const toggle = (list: number[], i: number) => list.includes(i) ? list.filter((n) => n !== i) : [...list, i];

  return (
    <>
      {results && (
        <MatchBanner open tone={!player ? "neutral" : finished ? !champions.length ? "neutral" : wonMatch ? "victory" : "defeat"
          : winner === undefined ? "neutral" : player.id === results[winner].id ? "victory" : "defeat"}
          title={finished ? "Battle Royale entschieden" : "Rundenergebnis"}
          subtitle={finished ? overall : winnerName ? winnerName + " gewinnt die Runde" + (state.byLot ? " · Losentscheid" : "") : "Keine Wertung · Kein Rundensieg"} />
      )}
      <div className={showing ? "min-h-0 flex-1" : "grid min-h-0 flex-1 grid-cols-[1fr_24rem] grid-rows-1 gap-4"}>
        {active ? (
          <WebPreview key={active.index} data-crit-surface>
            <WebPreviewBody title={label(active.index)} srcDoc={sandboxDocument(active.html)} referrerPolicy="no-referrer" />
          </WebPreview>
        ) : <Card><CardHeader><CardTitle>Keine spielbare Version</CardTitle></CardHeader></Card>}
        {!showing && (
          <Card className="min-h-0 overflow-y-auto">
            <CardHeader>
              <CardTitle>{results ? "Ergebnisse" : phase === "runoff" ? "Stichwahl" : "Geheime Abstimmung"}</CardTitle>
              <CardDescription>{results ? "Alle Builds lassen sich erneut ausprobieren."
                : !player ? "Die Gruppe stimmt ab." : voted ? "Stimme abgegeben." : voteLimit === 2 ? "Zwei verschiedene Favoriten auswählen." : "Einen Favoriten auswählen."}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {builds.map(({ index }) => {
                const result = results?.[index];
                return (
                  <div key={index} className="flex items-center gap-2">
                    <Button className="flex-1" size="sm" variant={active.index === index ? "default" : "outline"} onClick={() => setSelected(index)}>
                      {favorites.includes(index) && <Star />}{winner === index && <Trophy />}{label(index)}
                    </Button>
                    {result ? (
                      <Badge variant="secondary">{result.author} · {result.votes}{result.runoff !== undefined && " · Stichwahl " + result.runoff}</Badge>
                    ) : player && (
                      <Button size="sm" variant={choices.includes(index) ? "default" : "outline"}
                        disabled={voted || index === ownBuild || (choices.length >= voteLimit && !choices.includes(index))}
                        aria-pressed={choices.includes(index)} onClick={() => setChoices(toggle(choices, index))}>
                        {index === ownBuild ? "Eigener Build" : choices.includes(index) ? "Gewählt" : "Wählen"}
                      </Button>
                    )}
                  </div>
                );
              })}
              {state.winningPrompts?.map((text, i) => <CardDescription key={i} className="wrap-anywhere">Siegerprompt · {text ?? "Keine Abgabe"}</CardDescription>)}
            </CardContent>
          </Card>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        {showing ? (
          <>
            <Badge>{label(active.index)} · {active.index + 1}/{state.buildCount}</Badge>
            {player && <>
              {active.index === ownBuild ? <Badge variant="outline">Eigener Build</Badge> :
                <Button variant="outline" onClick={() => setFavorites(toggle(favorites, active.index))}>
                  <Star />{favorites.includes(active.index) ? "Gemerkt" : "Merken"}
                </Button>}
              <Button disabled={player.ready} onClick={() => send({ type: "skip", deadline: deadline! })}>
                {player.ready ? "Warten auf die Gruppe" : "Weiter"}
              </Button>
            </>}
          </>
        ) : results ? (
          <>
            <CardDescription>{finished ? "Endstand nach Runde " + state.round : "Nächste Runde nach Ablauf der Zeit oder sobald alle bereit sind"}</CardDescription>
            {player && <Button disabled={player.ready || players.length < minPlayers} onClick={() => send({ type: "ready" })}>
              {player.ready ? "Warten auf die Gruppe" : finished ? "Revanche" : "Bereit"}
            </Button>}
          </>
        ) : player && (
          <Button disabled={voted || choices.length !== voteLimit} onClick={() => send({ type: "vote", choices, deadline: deadline! })}>
            {voted ? "Abgegeben" : "Abstimmen · " + choices.length + "/" + voteLimit}
          </Button>
        )}
      </div>
    </>
  );
}

export function Royale({ state, send, live, offset, copied, onCopy }: Props & {
  live: boolean; offset: number; copied: boolean; onCopy: () => void;
}) {
  const now = useNow() + offset;
  const { phase, task, round, deadline } = state;
  const workshop = phase === "prompt" || phase === "building";
  if (phase === "lobby") return <Waiting state={state} send={send} copied={copied} onCopy={onCopy} />;
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <Card className="py-3">
        <CardHeader>
          <CardTitle>{task?.title}</CardTitle>
          <CardDescription>{task?.description}</CardDescription>
          <CardAction className="flex gap-2">
            <Badge variant="secondary">Battle Royale · Runde {round}/{maxRounds}</Badge>
            {deadline !== undefined && <Badge>{Math.max(0, Math.ceil((deadline - now) / 1000))} s</Badge>}
          </CardAction>
          <div className="col-span-full flex flex-wrap gap-1">
            {state.players.map((p) => <Badge key={p.id} variant="outline"><Trophy /> {p.name} · {p.wins}</Badge>)}
          </div>
        </CardHeader>
      </Card>
      {workshop ? <Workshop state={state} send={send} live={live} offset={offset} />
        : <Gallery key={phase === "runoff" ? "runoff" : state.results ? "results" : "showcase"} state={state} send={send} />}
    </section>
  );
}
