import { useEffect, useState, type ReactNode } from "react";
import type { Game, Player, Side } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { previewDocument } from "../preview/preview";
import { affected, deadlineFor } from "../../shared/items";
import { eCount, maxPromptLength, rules, wordCount } from "../../shared/wheel";
import { useAutoSubmit, useNow } from "./use-turn-clock";
import { playtestMs, turnBreakMs } from "../../shared/timing";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TurnWheel } from "./TurnWheel";
import { MatchGallery } from "./MatchGallery";
import { SidePanel } from "./SidePanel";
import { JuryFeedback } from "./JuryFeedback";
import { ChallengeResult } from "./Inventory";
import { EventLog } from "./EventLog";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { StatBar } from "@/components/stat-bar";
import { ActionProgress } from "@/components/action-progress";
import { KeybindHint } from "@/components/keybind-hint";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Megaphone, Target, Zap } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

const sides: Side[] = ["A", "B"];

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

  const turnDeadline = turn?.deadline;
  const myDeadline = turn && !viewing && !mine?.prompt && !turn.revealed ? deadlineFor(turn, me) : undefined;
  useAutoSubmit(prompt, myDeadline, turnDeadline, offset, send);

  if (!round || !turn) return null;
  const showChallenge = !!wheel && !spinning && !turn.revealed;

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

  // The prompt box lives inside the own chat column, like a messenger compose bar.
  const composer = !viewing && !round.verdict && playtestSeconds <= 0 && !turn.revealed ? (
    <PromptInput onSubmit={({ text }) => submit(text)}>
      <PromptInputBody>
        <PromptInputTextarea id="prompt" aria-label="Ihr Prompt" disabled={locked} maxLength={maxPromptLength}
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
            {wheel?.rule === "Wenig E" && <Badge variant="outline">{eCount(prompt)} × E/e</Badge>}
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
  ) : undefined;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      {spinning && (
        <Dialog open>
          <DialogContent showCloseButton={false} className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{turn.number === 1 ? `Runde ${round.number} startet` : `Zug ${turn.number} startet`} · {state.task?.title}</DialogTitle>
              <DialogDescription>{turn.constraint ?? state.task?.description}</DialogDescription>
            </DialogHeader>
            <TurnWheel wheel={wheel} round={round.number} turn={turn.number} now={serverNow} offset={offset} />
          </DialogContent>
        </Dialog>
      )}

      {!galleryTitles && (
        <Card className="gap-0 py-0">
          <div className="flex items-center gap-3 px-4 py-2">
          <Badge variant="secondary">Runde {round.number} · Zug {turn.number}/3</Badge>
          <div className="min-w-0 flex-1">
            <CardTitle id="task" className="flex items-center gap-2 text-xl"><Target className="size-5 shrink-0" />{state.task?.title}</CardTitle>
            <CardDescription>{state.task?.description}</CardDescription>
          </div>
          {turn.revealed && (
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
              {round.turns.map((past) => past.constraint && (
                <CardDescription key={past.number}><Badge variant="outline">Zug {past.number}</Badge> {past.constraint}</CardDescription>
              ))}
              {wheel && <CardDescription>{rules[wheel.rule]} Bei Gleichstand zählt die erste gültige Abgabe.</CardDescription>}
              <EventLog game={game} player={player} me={viewing ? undefined : me} className="max-h-60" />
            </DialogContent>
          </Dialog>
          {menu}
          </div>
          {(showChallenge || turn.constraint) && (
            <div className="flex flex-wrap items-stretch gap-2 border-t px-4 py-2">
              {showChallenge && (
                <div className="flex items-center gap-3 rounded-lg border-2 border-warning bg-warning/10 px-3 py-1.5 text-sm">
                  <Zap className="size-5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold uppercase">Challenge · {wheel.rule}</p>
                    <p>{rules[wheel.rule]}</p>
                  </div>
                  {!viewing && wheel.rule === "Punktlandung" && (
                    <StatBar className="w-32" label="Wörter" value={wordCount(prompt)} max={20} locale="de-DE" />
                  )}
                </div>
              )}
              {turn.constraint && (
                <div className="flex items-center gap-3 rounded-lg border-2 border-primary bg-primary/10 px-3 py-1.5 text-sm">
                  <Megaphone className="size-5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold uppercase">Neu vom Game Master · Zug {turn.number}</p>
                    <p>{turn.constraint}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Keep the preview frames mounted between turns. */}
      {galleryTitles ? (
        <MatchGallery rounds={game.rounds} titles={galleryTitles} players={room.players} />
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
            label={turn.number < 3 ? `Testzeit · Danach startet Zug ${turn.number + 1}` : "Testzeit · Danach entscheidet die Jury"}
            value={(turn.number < 3 ? turnBreakMs : playtestMs) / 1000 - playtestSeconds} max={(turn.number < 3 ? turnBreakMs : playtestMs) / 1000}
            hint={<CardDescription>Probiert eure Versionen aus. Wenn beide bereit sind, geht es sofort weiter.</CardDescription>} />
          {!viewing && (
            <Button disabled={ready} onClick={() => send({ type: "ready" })}>
              {ready ? "Warten auf Gegenseite" : turn.number < 3 ? `Bereit für Zug ${turn.number + 1}` : "Fertig getestet"}
            </Button>
          )}
        </div>
      ) : turn.revealed ? (
        <div role="status">
          <Shimmer>{planning ? "Der Game Master prüft beide Versionen und ergänzt die Aufgabe …"
            : state.playtestUntil !== undefined ? "Die Jury entscheidet …" : "Die Agenten arbeiten …"}</Shimmer>
        </div>
      ) : null}
    </section>
  );
}
