import { useEffect, useRef, useState } from "react";
import type { Game, Player, Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { affected, deadlineFor } from "../../shared/items";
import { promptLimit, rules, wordCount } from "../../shared/wheel";
import { ChallengeToast } from "./ChallengeToast";
import { TurnWheel } from "./TurnWheel";
import { MatchGallery } from "./MatchGallery";
import { SidePanel } from "./SidePanel";
import { EventLog } from "./EventLog";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Timer } from "lucide-react";
import { CooldownIndicator } from "@/components/cooldown-indicator";
import { MatchBanner } from "@/components/match-banner";
import { StatBar } from "@/components/stat-bar";
import { ActionProgress } from "@/components/action-progress";
import { KeybindHint } from "@/components/keybind-hint";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const sides: Side[] = ["A", "B"];
/** Matches `intermissionMs` in server/rooms/duel.ts. */
const nextRoundSeconds = 30;
/** Auto-submit this long before the own deadline. */
const autoSubmitLeadMs = 700;
/** Matches `playtestMs` in server/rooms/duel.ts. */
const playtestTotal = 30;

/** Ticks every 200 ms so the turn timer counts down smoothly. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(clock);
  }, []);
  return now;
}

export function Arena({ state, game, player, drafts, spyText, opponentMask, live, offset, send }: {
  state: Snapshot;
  game: Game;
  player: (side: Side) => Player | undefined;
  drafts: Partial<Record<Side, Draft>>;
  spyText: string;
  opponentMask: string;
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
  const [input, setInput] = useState<{ deadline: number; text: string }>();
  const [showChats, setShowChats] = useState(false);
  useEffect(() => setShowChats(false), [game.status]);

  // An old draft must never be sent when Spion activates on a different turn.
  const draft = input?.deadline === turn?.deadline ? input : undefined;
  const prompt = mine?.prompt ? "" : draft?.text ?? "";
  const serverNow = Math.max(state.now, now + offset);
  const wheel = turn?.wheel;
  const spinning = wheel && serverNow < wheel.opensAt;
  const locked = !turn || viewing || !!mine?.prompt || turn.revealed || spinning || serverNow >= deadlineFor(turn, me);
  const deadline = locked ? undefined : turn.deadline;
  const monitored = turn && !viewing && affected(turn, me, "Spion");
  useEffect(() => {
    if (deadline === undefined) return;
    if (monitored) send({ type: "typing", text: prompt, deadline });
    else send({ type: "typing", length: prompt.length, deadline });
  }, [deadline, monitored, prompt, send]);

  // When time runs out, send whatever is in the box. The server rejects late prompts,
  // so fire a little early; background tabs can delay timers by up to a second.
  const latest = useRef(prompt);
  latest.current = prompt;
  const turnDeadline = turn?.deadline;
  const myDeadline = turn && !viewing && !mine?.prompt && !turn.revealed ? deadlineFor(turn, me) : undefined;
  useEffect(() => {
    if (myDeadline === undefined || turnDeadline === undefined) return;
    const delay = myDeadline - autoSubmitLeadMs - (Date.now() + offset);
    if (delay + autoSubmitLeadMs <= 0) return;
    const timer = setTimeout(() => {
      const text = latest.current.trim();
      if (text) send({ type: "prompt", text, deadline: turnDeadline });
    }, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [myDeadline, turnDeadline, offset, send]);

  if (!round || !turn) return null;

  const remaining = (side: Side) => Math.max(0, deadlineFor(turn, side) - serverNow);
  const playtestSeconds = state.playtestUntil === undefined ? 0 : Math.max(0, Math.ceil((state.playtestUntil - serverNow) / 1000));
  const planning = turn.number < 3 && turn.revealed && Object.values(turn.entries)
    .every((entry) => !entry.prompt || entry.agentReply !== undefined);
  const ready = !viewing && player(me)?.ready;
  const verdict = round.verdict;
  const finished = game.status === "finished";
  const galleryTitles = finished && !showChats ? state.roundTitles : undefined;

  function submit(text: string) {
    text = text.trim();
    if (!turn || locked || !text) return;
    send({ type: "prompt", text, deadline: turn.deadline });
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      {spinning && (
        <TurnWheel wheel={wheel} round={round.number} turn={turn.number} constraint={turn.constraint} now={serverNow} offset={offset} />
      )}
      <Card className={galleryTitles ? "hidden" : "flex-row items-start gap-3 py-4 pr-4"}>
        <CardHeader className="flex-1">
          <CardTitle id="task">{state.task?.title}</CardTitle>
          <CardDescription>{state.task?.description}</CardDescription>
          {round.turns.map((past) => past.constraint && (
            <CardDescription key={past.number} className="col-span-full">
              <Badge variant={past === turn ? "default" : "outline"}>Game Master · Zug {past.number}</Badge> {past.constraint}
            </CardDescription>
          ))}
          <CardAction><Badge variant="secondary">Runde {round.number} · Zug {turn.number}/3</Badge></CardAction>
        </CardHeader>
        <EventLog game={game} player={player} me={viewing ? undefined : me} className="max-h-20 w-80 shrink-0" />
      </Card>

      {wheel && !spinning && !finished && <ChallengeToast key={turn.deadline} wheel={wheel} turn={turn} player={player} me={viewing ? undefined : me} prompt={prompt} />}

      {/* Keep the preview frames mounted between turns. */}
      {galleryTitles ? (
        <MatchGallery rounds={game.rounds} titles={galleryTitles} players={room.players} />
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
          {sides.map((side) => (
            <SidePanel key={side} side={side} wins={side === "A" ? game.scoreA : game.scoreB} me={me} player={player(side)} round={round} turn={turn} drafts={drafts}
              preview={previewDocument(round, turn, drafts, side)}
              roomSubmitted={room.submitted} now={serverNow} send={send}
              timer={turn.revealed ? undefined : {
                remaining: remaining(side) / 1000,
                duration: (state.turnMs + Math.max(turn.entries[side].mineDeadline ?? turn.deadline, deadlineFor(turn, side)) - turn.deadline) / 1000,
              }}
              maskedText={!viewing && side !== me && !turn.revealed ? opponentMask : undefined}
              spiedText={!viewing && side !== me && !turn.revealed && affected(turn, side, "Spion")
                ? turn.entries[side].prompt ?? spyText : undefined}
              expired={remaining(side) === 0} submitted={room.submitted[side]} />
          ))}
        </div>
      )}

      {verdict ? (
        <div className="flex items-center gap-4">
          <div className="grid flex-1 gap-2">
            <MatchBanner open tone={viewing ? "neutral" : verdict.winnerSide === me ? "victory" : "defeat"}
              title={viewing ? "Ergebnis" : verdict.winnerSide === me ? "Sieg" : "Niederlage"}
              subtitle={`${player(verdict.winnerSide)?.name} gewinnt ${finished ? "das Duell" : "die Runde"} · ${game.scoreA} : ${game.scoreB}`} />
            <CardDescription aria-live="polite">{verdict.reason}</CardDescription>
          </div>
          {state.nextRoundAt !== undefined && (
            <CooldownIndicator className="size-10 rounded-full" label="Nächste Runde"
              remaining={Math.max(0, (state.nextRoundAt - serverNow) / 1000)} duration={nextRoundSeconds}
              showValue={false} sweep="elapsed" sweepClassName="bg-primary">
              <Timer />
            </CooldownIndicator>
          )}
          {finished && (
            <Button variant="outline" onClick={() => setShowChats(!showChats)}>
              {showChats ? "Alle Runden" : "Chats der letzten Runde"}
            </Button>
          )}
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : finished ? "Revanche" : "Bereit"}
            </Button>
          )}
        </div>
      ) : playtestSeconds > 0 ? (
        <ActionProgress className="mx-auto max-w-xl" label="Zeit zum Ausprobieren" value={playtestTotal - playtestSeconds} max={playtestTotal}
          hint={<CardDescription>Das Juryurteil folgt nach der Testzeit.</CardDescription>} />
      ) : turn.revealed ? (
        <div role="status">
          <Shimmer>{planning ? "Der Game Master prüft beide Versionen und ergänzt die Aufgabe …"
            : state.playtestUntil !== undefined ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</Shimmer>
        </div>
      ) : !viewing && (
        <PromptInput onSubmit={({ text }) => submit(text)}>
          <PromptInputBody>
            <PromptInputTextarea id="prompt" aria-label="Ihr Prompt" disabled={locked} maxLength={promptLimit(wheel, me)}
              value={prompt} onChange={(e) => setInput({ text: e.target.value, deadline: turn.deadline })}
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
            <div className="flex items-center gap-2">
              {!locked && <KeybindHint keys={["Enter"]} label="Senden" />}
              <PromptInputSubmit disabled={locked || !prompt.trim()} aria-label="Prompt senden" />
            </div>
          </PromptInputFooter>
        </PromptInput>
      )}
    </section>
  );
}
