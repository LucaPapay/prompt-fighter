import { useEffect, useState } from "react";
import type { Game, Player, Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { SidePanel } from "./SidePanel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";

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

export function Arena({ state, game, me, player, drafts, live, offset, send }: {
  state: Snapshot;
  game: Game;
  me: Side;
  player: (side: Side) => Player | undefined;
  drafts: Partial<Record<Side, Draft>>;
  live: boolean;
  offset: number;
  send: (command: Command) => void;
}) {
  const { room } = state;
  const round = game.rounds.at(-1);
  const turn = round?.turns.at(-1);
  const mine = turn?.entries[me];
  const now = useNow();
  const [prompt, setPrompt] = useState("");

  // Each new turn starts with an empty prompt box.
  useEffect(() => setPrompt(""), [turn?.deadline]);

  if (!round || !turn) return null;

  const ms = Math.min(state.turnMs, Math.max(0, turn.deadline - offset - now));
  const locked = !!mine?.prompt || turn.revealed || ms === 0;
  const judging = turn.number === 3 && Object.values(turn.entries)
    .every((entry) => !entry.prompt || entry.html !== undefined);
  const ready = player(me)?.ready;

  function submit() {
    const text = prompt.trim();
    if (turn && !locked && text) send({ type: "prompt", text, deadline: turn.deadline });
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="grid gap-2">
          <Label id="task">{state.task?.title}</Label>
          <CardDescription>{state.task?.description}</CardDescription>
        </div>
        <div className="grid gap-2">
          <div className="flex gap-2">
            <Badge>Spielstand {game.scoreA} : {game.scoreB}</Badge>
            <Badge variant="secondary">Runde {round.number} / 3</Badge>
            <Badge variant="secondary">Zug {turn.number} / 3</Badge>
          </div>
          {!turn.revealed && (
            <div className="flex items-center gap-2">
              <Progress value={ms / state.turnMs * 100} aria-label="Verbleibende Zeit" />
              <Badge variant="outline">{Math.ceil(ms / 1000)} s</Badge>
            </div>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
        {sides.map((side) => (
          <SidePanel key={side} side={side} me={me} player={player(side)} round={round} turn={turn} drafts={drafts}
            preview={previewDocument(round, turn, drafts, side)}
            submitted={me === side ? !!mine?.prompt : room.opponentSubmitted} />
        ))}
      </div>

      {round.verdict ? (
        <div className="flex items-center gap-4">
          <Alert aria-live="polite">
            <AlertTitle>{player(round.verdict.winnerSide)?.name} gewinnt {game.status === "finished" ? "das Duell" : "die Runde"}</AlertTitle>
            <AlertDescription>{round.verdict.reason}</AlertDescription>
          </Alert>
          <Button disabled={ready} onClick={() => send({ type: "ready" })}>
            {ready ? "Warten auf Gegenseite" : game.status === "finished" ? "Revanche" : "Nächste Runde"}
          </Button>
        </div>
      ) : turn.revealed ? (
        <Alert role="status">
          <AlertTitle>{judging ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</AlertTitle>
        </Alert>
      ) : (
        <form className="flex items-center gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Label htmlFor="prompt" className="shrink-0">Ihr Prompt</Label>
          <Textarea id="prompt" className="h-16 field-sizing-fixed" disabled={locked} maxLength={2000}
            value={prompt} onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
            }}
            placeholder={live ? "Was soll Ihr Agent erstellen oder verbessern?" : "Demo: Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün"} />
          <div className="grid shrink-0 gap-2">
            <Button disabled={locked || !prompt.trim()}>{mine?.prompt ? "Abgegeben" : "Prompt senden"}</Button>
            <CardDescription>{room.opponentSubmitted ? "Gegenseite hat abgegeben" : "Verdeckt bis zum Zeitablauf"}</CardDescription>
          </div>
        </form>
      )}
    </section>
  );
}
