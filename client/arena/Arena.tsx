import { useEffect, useState } from "react";
import type { Game, Player, Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { affected, deadlineFor } from "../../shared/items";
import { promptLimit, rules, wordCount } from "../../shared/wheel";
import { TurnWheel } from "./TurnWheel";
import { SidePanel } from "./SidePanel";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Timer } from "lucide-react";
import { CooldownIndicator } from "@/components/cooldown-indicator";
import { MatchBanner } from "@/components/match-banner";
import { QuestTracker } from "@/components/quest-tracker";
import { StatBar } from "@/components/stat-bar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const sides: Side[] = ["A", "B"];
/** Matches `intermissionMs` in server/rooms/duel.ts. */
const nextRoundSeconds = 30;

/** Ticks every 200 ms so the turn timer counts down smoothly. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(clock);
  }, []);
  return now;
}

export function Arena({ state, game, player, drafts, spyText, live, offset, send }: {
  state: Snapshot;
  game: Game;
  player: (side: Side) => Player | undefined;
  drafts: Partial<Record<Side, Draft>>;
  spyText: string;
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

  const monitored = turn && !viewing && !turn.revealed && !mine?.prompt && affected(turn, me, "Spion");
  const deadline = turn?.deadline;
  useEffect(() => {
    if (monitored && deadline !== undefined) send({ type: "typing", text: prompt, deadline });
  }, [monitored, deadline, prompt, send]);

  if (!round || !turn) return null;

  const serverNow = Math.max(state.now, now + offset);
  const wheel = turn.wheel;
  const spinning = wheel && serverNow < wheel.opensAt;
  const remaining = (side: Side) => Math.max(0, deadlineFor(turn, side) - serverNow);
  const locked = viewing || !!mine?.prompt || turn.revealed || remaining(me) === 0;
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
      {spinning && (
        <TurnWheel wheel={wheel} round={round.number} turn={turn.number} now={serverNow} offset={offset} />
      )}
      <Card className={spinning ? "hidden" : "gap-3 py-4"}>
        <CardHeader>
          <CardTitle id="task">{state.task?.title}</CardTitle>
          <CardDescription>{state.task?.description}</CardDescription>
          <CardAction><Badge variant="secondary">Runde {round.number} · Zug {turn.number}/3</Badge></CardAction>
          {wheel && (
            <QuestTracker role="status" className="w-full"
              title={`${wheel.target ? `Mine für ${wheel.target}` : "Challenge"} · ${wheel.rule}`}
              objectives={[
                { id: "rule", label: rules[wheel.rule] },
                ...(wheel.target ? [] : [{
                  id: "reward",
                  label: !turn.revealed ? "Gewinn · Ein Item" : turn.reward
                    ? `${turn.reward.side} gewinnt ${turn.reward.item}` : "Kein Item",
                  done: !!turn.reward,
                }]),
              ]} />
          )}
        </CardHeader>
        {!turn.revealed && (
          <CardContent className="grid grid-cols-2 gap-4">
            {sides.map((side) => {
              const ms = remaining(side);
              const base = turn.entries[side].mineDeadline ?? turn.deadline;
              const total = state.turnMs + Math.max(base, deadlineFor(turn, side)) - turn.deadline;
              return (
                <StatBar key={side} label={`${player(side)?.name ?? side}${room.submitted[side] ? " · Abgegeben" : ""}`}
                  value={room.submitted[side] ? 0 : Math.ceil(ms / 1000)} max={Math.ceil(total / 1000)} unit="s" locale="de-DE" icon={<Timer />} />
              );
            })}
          </CardContent>
        )}
      </Card>

      {/* Keep the preview frames mounted between turns. */}
      <div className={spinning ? "hidden" : "grid min-h-0 flex-1 grid-cols-2 gap-4"}>
        {sides.map((side) => (
          <SidePanel key={side} side={side} wins={side === "A" ? game.scoreA : game.scoreB} me={me} player={player(side)} round={round} turn={turn} drafts={drafts}
            preview={previewDocument(round, turn, drafts, side)}
            roomSubmitted={room.submitted} now={serverNow} send={send}
            spiedText={!viewing && side !== me && !turn.revealed && affected(turn, side, "Spion")
              ? turn.entries[side].prompt ?? spyText : undefined}
            expired={remaining(side) === 0} submitted={room.submitted[side]} />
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
          {state.nextRoundAt !== undefined && (
            <CooldownIndicator label="Nächste Runde" remaining={Math.max(0, Math.ceil((state.nextRoundAt - serverNow) / 1000))}
              duration={nextRoundSeconds}>
              <Timer />
            </CooldownIndicator>
          )}
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : finished ? "Revanche" : "Bereit"}
            </Button>
          )}
        </div>
      ) : turn.revealed ? (
        <div role="status">
          <Shimmer>{judging ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</Shimmer>
        </div>
      ) : !viewing && !spinning && (
        <PromptInput onSubmit={({ text }) => submit(text)}>
          <PromptInputBody>
            <PromptInputTextarea id="prompt" aria-label="Ihr Prompt" disabled={locked} maxLength={promptLimit(wheel, me)}
              value={prompt} onChange={(e) => setPrompt(e.target.value)}
              placeholder={live ? "Ihr Agent kennt die Aufgabe nicht. Was soll er bauen?" : "Demo: Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün"} />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <CardDescription>
                {wheel?.rule === "Punktlandung" && (
                  <StatBar className="w-48" label="Wörter" value={wordCount(prompt)} max={20} locale="de-DE" />
                )}
                {wheel?.rule === "Kurz & knapp" && <Badge variant="outline">{[...prompt.trim()].length} Zeichen</Badge>}
                {wheel?.rule === "Ohne E" && /[eE]/.test(prompt) && <Badge variant="destructive">E gefunden</Badge>}
                {wheel?.rule === "Zeichenmine" && wheel.target === me && (
                  <StatBar className="w-48" label="Zeichen" value={prompt.length} max={promptLimit(wheel, me)} tone="destructive" locale="de-DE" />
                )}
                {affected(turn, me, "Spion") ? "Spion aktiv · Die Gegenseite sieht Ihren Prompt."
                  : room.opponentSubmitted && "Gegenseite hat abgegeben"}
              </CardDescription>
            </PromptInputTools>
            <PromptInputSubmit disabled={locked || !prompt.trim()} aria-label="Prompt senden" />
          </PromptInputFooter>
        </PromptInput>
      )}
    </section>
  );
}
