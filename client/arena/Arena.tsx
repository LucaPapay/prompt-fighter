import { useEffect, useState } from "react";
import type { Game, Player, Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { SidePanel } from "./SidePanel";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { MatchBanner } from "@/components/match-banner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const sides: Side[] = ["A", "B"];

/** Ticks every 200 ms so the turn timer counts down smoothly. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(clock);
  }, []);
  return now;
}

export function Arena({ state, game, player, drafts, live, offset, send }: {
  state: Snapshot;
  game: Game;
  player: (side: Side) => Player | undefined;
  drafts: Partial<Record<Side, Draft>>;
  live: boolean;
  offset: number;
  send: (command: Command) => void;
}) {
  const { room, side: me } = state;
  const viewing = me === "viewer";
  const round = game.rounds.at(-1);
  const turn = round?.turns.at(-1);
  const mine = viewing ? undefined : turn?.entries[me];
  const now = useNow();
  const [prompt, setPrompt] = useState("");

  // Each new turn starts with an empty prompt box.
  useEffect(() => setPrompt(""), [turn?.deadline]);

  if (!round || !turn) return null;

  const ms = Math.min(state.turnMs, Math.max(0, turn.deadline - offset - now));
  const locked = viewing || !!mine?.prompt || turn.revealed || ms === 0;
  const judging = turn.number === 3 && Object.values(turn.entries)
    .every((entry) => !entry.prompt || entry.html !== undefined);
  const ready = !viewing && player(me)?.ready;
  const verdict = round.verdict;
  const finished = game.status === "finished";

  function submit(text: string) {
    text = text.trim();
    if (!turn || locked || !text) return;
    send({ type: "prompt", text, deadline: turn.deadline });
    setPrompt("");
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <Card className="gap-3 py-4">
        <CardHeader>
          <CardTitle id="task">{state.task?.title}</CardTitle>
          <CardDescription>{state.task?.description}</CardDescription>
          <CardAction><Badge variant="secondary">Zug {turn.number}/3</Badge></CardAction>
        </CardHeader>
        {!turn.revealed && (
          <CardContent><Progress value={ms / state.turnMs * 100} aria-label="Verbleibende Zeit" /></CardContent>
        )}
      </Card>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
        {sides.map((side) => (
          <SidePanel key={side} side={side} wins={side === "A" ? game.scoreA : game.scoreB} me={me} player={player(side)} round={round} turn={turn} drafts={drafts}
            preview={previewDocument(round, turn, drafts, side)}
            submitted={room.submitted[side]} />
        ))}
      </div>

      {verdict ? (
        <div className="flex items-center gap-4">
          <div className="grid flex-1 gap-2">
            <MatchBanner open tone={viewing ? "neutral" : verdict.winnerSide === me ? "victory" : "defeat"}
              title={viewing ? "Ergebnis" : verdict.winnerSide === me ? "Sieg" : "Niederlage"}
              subtitle={`${player(verdict.winnerSide)?.name} gewinnt ${finished ? "das Duell" : "die Runde"} · ${game.scoreA} : ${game.scoreB}`} />
            <CardDescription aria-live="polite">{verdict.reason}</CardDescription>
          </div>
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : finished ? "Revanche" : "Nächste Runde"}
            </Button>
          )}
        </div>
      ) : turn.revealed ? (
        <div role="status">
          <Shimmer>{judging ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</Shimmer>
        </div>
      ) : !viewing && (
        <PromptInput onSubmit={({ text }) => submit(text)}>
          <PromptInputBody>
            <PromptInputTextarea id="prompt" aria-label="Ihr Prompt" disabled={locked} maxLength={2000}
              value={prompt} onChange={(e) => setPrompt(e.target.value)}
              placeholder={live ? "Was soll Ihr Agent erstellen oder verbessern?" : "Demo: Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün"} />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <CardDescription>
                {room.opponentSubmitted && "Gegenseite hat abgegeben"}
              </CardDescription>
            </PromptInputTools>
            <PromptInputSubmit disabled={locked || !prompt.trim()} aria-label="Prompt senden" />
          </PromptInputFooter>
        </PromptInput>
      )}
    </section>
  );
}
