import { useEffect, useState, type ReactNode } from "react";
import { maxRounds, type Game, type Player, type Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { affected, deadlineFor } from "../../shared/items";
import { challengeScore, forbiddenWord, isEffect, maxPromptLength, ruleText } from "../../shared/wheel";
import { useAutoSubmit, useNow } from "./use-turn-clock";
import { playtestMs } from "../../shared/timing";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TurnWheel } from "./TurnWheel";
import { MatchGallery } from "./MatchGallery";
import { SidePanel } from "./SidePanel";
import { JuryFeedback } from "./JuryFeedback";
import { ChallengeResult, Inventory } from "./Inventory";
import { EventLog } from "./EventLog";
import { PromptInput, PromptInputBody, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { ActionProgress } from "@/components/action-progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Gift, Target, Zap } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

const sides: Side[] = ["A", "B"];

// Both players get the same swapped keys for this round.
const layouts = ["eirtas", "aoustn", "enitdl", "eranuo"];
function swappedKey(key: string, seed: number) {
  const keys = layouts[seed % layouts.length];
  const index = keys.indexOf(key.toLowerCase());
  if (index < 0 || key.length !== 1) return key;
  const swapped = keys[index ^ 1];
  return key === key.toUpperCase() ? swapped.toUpperCase() : swapped;
}

export function Arena({ state, game, player, drafts, spyText, opponentMask, live, offset, send, menu }: {
  state: Snapshot;
  game: Game;
  player: (side: Side) => Player | undefined;
  drafts: Partial<Record<Side, Draft>>;
  spyText: string;
  opponentMask: string;
  live: boolean;
  offset: number;
  send: (command: Command) => void;
  /** Status badges and the leave menu, in place of the app header during a duel. */
  menu?: ReactNode;
}) {
  const { room, side: me } = state;
  const viewing = me === "viewer";
  const round = game.rounds.at(-1);
  const turn = round?.turns.at(-1);
  const mine = viewing ? undefined : turn?.entries[me];
  const now = useNow();
  const [input, setInput] = useState<{ deadline: number; text: string; startedAt: number }>();
  const [showChats, setShowChats] = useState(false);
  useEffect(() => setShowChats(false), [game.status]);

  // An old draft must never be sent when Spion activates in a different round.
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

  const turnDeadline = turn?.deadline;
  const myDeadline = turn && !viewing && !mine?.prompt && !turn.revealed ? deadlineFor(turn, me) : undefined;
  const blocked = wheel?.rule === "Tabu" && round && forbiddenWord(round.taskId, prompt);
  useAutoSubmit(blocked ? "" : prompt, myDeadline, turnDeadline, offset, send);

  if (!round || !turn) return null;
  const showChallenge = !!wheel && !spinning && !turn.revealed;
  const effect = wheel && isEffect(wheel.rule);
  const counter = showChallenge && !viewing && !isEffect(wheel.rule) && challengeScore(wheel.rule, mine?.prompt ?? prompt).label;
  const drunk = wheel?.rule === "Betrunken";
  const appendOnly = wheel?.rule === "Kein Zurück";
  const blurred = wheel?.rule === "Gedächtnisverlust" && draft && serverNow >= draft.startedAt + 5000;
  const write = (text: string) => setInput({ text, deadline: turn.deadline, startedAt: draft?.startedAt ?? serverNow });

  const remaining = (side: Side) => Math.max(0, deadlineFor(turn, side) - serverNow);
  const playtestSeconds = state.playtestUntil === undefined ? 0 : Math.max(0, Math.ceil((state.playtestUntil - serverNow) / 1000));
  const ready = !viewing && player(me)?.ready;
  const verdict = round.verdict;
  const finished = game.status === "finished";
  const galleryTitles = finished && !showChats ? state.roundTitles : undefined;

  function submit(text: string) {
    text = text.trim();
    if (!turn || locked || blocked || !text) return;
    send({ type: "prompt", text, deadline: turn.deadline });
  }

  // The prompt box lives inside the own chat column, like a messenger compose bar.
  const composer = !viewing && !round.verdict && playtestSeconds <= 0 && !turn.revealed ? (
    <div className="composer-pill grid gap-1">
      <div className="flex min-h-5 flex-wrap items-center gap-2 px-3 text-xs text-muted-foreground">
        {blocked && <Badge variant="destructive">„{blocked}“ entfernen, sonst keine Abgabe</Badge>}
        {counter && <Badge variant="outline">{counter}</Badge>}
        <span>{affected(turn, me, "Spion") ? "Spion aktiv · Die Gegenseite sieht Ihren Prompt."
          : room.opponentSubmitted && "Gegenseite hat abgegeben"}</span>
      </div>
      <PromptInput onSubmit={({ text }) => submit(text)}>
        <PromptInputBody>
          <PromptInputTextarea id="prompt" aria-label="Ihr Prompt" disabled={locked} maxLength={maxPromptLength}
            className={`min-h-16 py-4 pl-5 ${blurred ? "blur-sm" : ""}`} value={prompt}
            spellCheck={!effect}
            onCopy={(event) => { if (blurred) event.preventDefault(); }}
            onCut={(event) => { if (appendOnly || blurred) event.preventDefault(); }}
            onPaste={(event) => { if (drunk) event.preventDefault(); }}
            onDrop={(event) => { if (drunk || appendOnly) event.preventDefault(); }}
            onKeyDown={(event) => {
              if (appendOnly && (event.key === "Backspace" || event.key === "Delete")) event.preventDefault();
              if (!drunk || event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return;
              const key = swappedKey(event.key, wheel.opensAt);
              if (key === event.key) return;
              event.preventDefault();
              const field = event.currentTarget;
              if (field.value.length >= maxPromptLength && field.selectionStart === field.selectionEnd) return;
              field.setRangeText(key, field.selectionStart, field.selectionEnd, "end");
              write(field.value);
            }}
            onChange={(event) => {
              const field = event.currentTarget;
              if (appendOnly && !field.value.startsWith(prompt)) {
                field.value = prompt;
                field.setSelectionRange(prompt.length, prompt.length);
                return;
              }
              write(field.value);
            }}
            placeholder={live ? "Was soll Ihr Agent bauen?" : "Demo: Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün"} />
        </PromptInputBody>
        <InputGroupAddon align="inline-end" className="self-end pr-3 pb-3">
          <PromptInputSubmit className="size-9" disabled={locked || !!blocked || !prompt.trim()} aria-label="Prompt senden" />
        </InputGroupAddon>
      </PromptInput>
    </div>
  ) : undefined;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      {spinning && (
        <Dialog open>
          <DialogContent showCloseButton={false} className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Runde {round.number} startet · {state.task?.title}</DialogTitle>
              <DialogDescription>{state.task?.description}</DialogDescription>
            </DialogHeader>
            <TurnWheel wheel={wheel} round={round.number} taskId={round.taskId} now={serverNow} offset={offset} />
          </DialogContent>
        </Dialog>
      )}

      {!galleryTitles && (
        <Card className="gap-0 py-0">
          <div className="flex items-center gap-3 px-4 py-2">
          <Badge variant="secondary">Runde {round.number}/{maxRounds}</Badge>
          <div className="min-w-0 flex-1">
            <CardTitle id="task" className="flex items-center gap-2 text-xl"><Target className="size-5 shrink-0" />{state.task?.title}</CardTitle>
            <CardDescription>{state.task?.description}</CardDescription>
          </div>
          {turn.revealed && !effect && (
            <ChallengeResult key={`challenge-${turn.deadline}`} round={round.number} turn={turn} now={serverNow}
              winner={turn.reward && player(turn.reward.side)?.name} />
          )}
          <Dialog key={turn.deadline}>
            <DialogTrigger asChild><Button variant="outline" size="sm">Details</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Runde {round.number} · {state.task?.title}</DialogTitle>
                <DialogDescription>{state.task?.description}</DialogDescription>
              </DialogHeader>
              {wheel && <CardDescription>{ruleText(wheel.rule, round.taskId)} {effect ? "Für beide, ohne Item." : "Bei Gleichstand zählt die erste gültige Abgabe."}</CardDescription>}
              <EventLog game={game} player={player} me={viewing ? undefined : me} className="max-h-60" />
            </DialogContent>
          </Dialog>
          {menu}
          </div>
          {showChallenge && (
            <div className="flex justify-center border-t px-4 py-2">
              <div className={`flex items-center gap-3 rounded-lg border-2 px-3 py-1.5 text-sm ${effect ? "border-violet-500 bg-violet-500/10" : "border-warning bg-warning/10"}`}>
                {effect ? <Zap className="size-5 shrink-0" /> : <Gift className="size-5 shrink-0" />}
                <div>
                  <p className="text-xs font-semibold uppercase">{effect ? "Für beide · Kein Item" : "Item-Challenge"} · {wheel.rule}</p>
                  <p>{ruleText(wheel.rule, round.taskId)}</p>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {galleryTitles ? (
        <>
          <div className="grid grid-cols-2 gap-4">
            {room.players.map((p) => p && (
              <Card key={p.side} className="min-w-0 flex-row items-center justify-between gap-2 px-4 py-2">
                <CardTitle className="truncate">{p.side} · {p.name}</CardTitle>
                <Inventory player={p} />
              </Card>
            ))}
          </div>
          <MatchGallery rounds={game.rounds} titles={galleryTitles} players={room.players} />
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
          {sides.map((side) => (
            <SidePanel key={side} side={side} wins={side === "A" ? game.scoreA : game.scoreB} me={me} player={player(side)} round={round} turn={turn} drafts={drafts}
              preview={previewDocument(round, turn, drafts, side)}
              roomSubmitted={room.submitted} now={serverNow} send={send}
              timer={turn.revealed || spinning ? undefined : {
                remaining: remaining(side) / 1000,
                duration: (state.turnMs + Math.max(turn.deadline, deadlineFor(turn, side)) - turn.deadline) / 1000,
              }}
              composer={side === me ? composer : undefined}
              maskedText={!viewing && side !== me && !turn.revealed ? opponentMask : undefined}
              spiedText={!viewing && side !== me && !turn.revealed && affected(turn, side, "Spion")
                ? turn.entries[side].prompt ?? spyText : undefined}
              expired={remaining(side) === 0} submitted={room.submitted[side]} />
          ))}
        </div>
      )}

      {verdict ? (
        <div className="flex items-center gap-3">
          <Badge variant={viewing || verdict.winnerSide === me ? "default" : "secondary"}>
            {viewing ? player(verdict.winnerSide)?.name + " gewinnt" : verdict.winnerSide === me ? "Sieg" : "Niederlage"} · {game.scoreA} : {game.scoreB}
          </Badge>
          <CardDescription className="flex-1" aria-live="polite">{verdict.reason}</CardDescription>
          <Dialog key={turn.deadline}>
            <DialogTrigger asChild><Button variant="outline" size="sm">Jury-Feedback</Button></DialogTrigger>
            <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>Juryurteil</DialogTitle>
                <DialogDescription>Bewertung der fertigen Apps und der Prompts pro Runde.</DialogDescription>
              </DialogHeader>
              {game.rounds.toReversed().map(({ number, verdict: result }) => result && (
                <div key={number} className="grid gap-2">
                  <CardTitle>Runde {number} · {player(result.winnerSide)?.name} gewinnt</CardTitle>
                  <JuryFeedback result={result} name={(side) => player(side)?.name ?? side} />
                </div>
              ))}
            </DialogContent>
          </Dialog>
          {state.nextRoundAt !== undefined && (
            <Badge variant="outline">Nächste Runde in {Math.max(0, Math.ceil((state.nextRoundAt - serverNow) / 1000))} s</Badge>
          )}
          {finished && (
            <Button variant="outline" onClick={() => setShowChats(!showChats)}>
              {showChats ? "Alle Runden" : "Letzte Chats"}
            </Button>
          )}
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : finished ? "Revanche" : "Bereit"}
            </Button>
          )}
        </div>
      ) : playtestSeconds > 0 ? (
        <div className="mx-auto flex w-full max-w-2xl items-end gap-4">
          <ActionProgress className="flex-1"
            label="Testzeit · Danach entscheidet die Jury"
            value={playtestMs / 1000 - playtestSeconds} max={playtestMs / 1000}
            hint={<CardDescription>Probiert eure Versionen aus. Wenn beide bereit sind, geht es sofort weiter.</CardDescription>} />
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : "Fertig getestet"}
            </Button>
          )}
        </div>
      ) : turn.revealed ? (
        <div role="status">
          <Shimmer>{state.playtestUntil !== undefined ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</Shimmer>
        </div>
      ) : null}
    </section>
  );
}
