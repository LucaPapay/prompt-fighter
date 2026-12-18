import { useEffect } from "react";
import { useStickToBottomContext } from "use-stick-to-bottom";
import { affected } from "../../shared/items";
import { items, type Entry, type Player, type Round, type Side, type Turn } from "../../shared/game";
import type { Command, Draft, Snapshot } from "../../shared/messages";
import { currentDraft, isBuilding } from "../preview/preview";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "@/components/ai-elements/reasoning";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { WebPreview, WebPreviewBody } from "@/components/ai-elements/web-preview";
import { Inventory, LootDrop, SabotageForm } from "./Inventory";
import { ChatDivider, EmptyPreview, OpponentEmptyChat, OwnEmptyChat, TypingDots } from "./ChatParts";
import { useState } from "react";
import { Bot, Check, Timer, Trophy } from "lucide-react";
import { CooldownIndicator } from "@/components/cooldown-indicator";
import { CurrencyCounter } from "@/components/currency-counter";
import { PlayerCard } from "@/components/player-card";
import { Badge } from "@/components/ui/badge";

/**
 * There is no model reasoning to show yet, so the trace lists the build steps
 * the client can observe from the streamed draft.
 */
function buildTrace(entry: Entry, draft: Draft | undefined, building: boolean) {
  const html = building ? draft?.html : entry.html;
  return [
    "- Prompt aufgedeckt",
    html ? `- Seite erzeugt: ${html.length.toLocaleString("de")} Zeichen HTML` : "- Seite wird erzeugt",
    !building && (entry.html ? "- Vorschau aktualisiert" : "- Keine neue Version, letzte Vorschau bleibt"),
  ].filter(Boolean).join("\n");
}

/**
 * The chat box shrinks when the prompt input returns for the next turn.
 * Stick-to-bottom only follows content growth, so scroll on turn changes too.
 */
function FollowLatest({ version }: { version: string }) {
  const { scrollToBottom } = useStickToBottomContext();
  useEffect(() => { void scrollToBottom("instant"); }, [version, scrollToBottom]);
  return null;
}

function thinking(streaming: boolean, duration?: number) {
  if (streaming || duration === 0) return <Shimmer duration={1}>Agent arbeitet …</Shimmer>;
  return <p>{duration === undefined ? "Build abgeschlossen" : `Gearbeitet für ${duration} s`}</p>;
}

/** One player's column: live preview on top, agent chat below. */
export function SidePanel({ side, wins, me, player, round, turn, drafts, preview, submitted, expired, spiedText, maskedText, roomSubmitted, now, send, timer, composer }: {
  side: Side;
  wins: number;
  me: Snapshot["side"];
  player?: Player;
  round: Round;
  turn: Turn;
  drafts: Partial<Record<Side, Draft>>;
  preview?: string;
  submitted: boolean;
  expired: boolean;
  spiedText?: string;
  maskedText?: string;
  roomSubmitted: Snapshot["room"]["submitted"];
  now: number;
  send: (command: Command) => void;
  /** Seconds left and total for this side while the turn is open. */
  timer?: { remaining: number; duration: number };
  /** Prompt box for the own column, docked at the bottom of the chat. */
  composer?: React.ReactNode;
}) {
  const [sabotage, setSabotage] = useState(false);
  const building = isBuilding(turn, side);
  const draft = currentDraft(turn, drafts, side);
  const testing = turn.number === 3 && turn.revealed && !building;
  const status = round.verdict ? (round.verdict.winnerSide === side ? "Sieg" : "Niederlage")
    : building ? "Agent arbeitet" : testing ? (preview ? "Spielbereit" : "Keine Version") : !turn.revealed && submitted ? "Abgegeben"
    : turn.revealed ? "Wartet" : expired ? "Zeit abgelaufen" : "Schreibt";
  const name = player?.name ?? side;
  const visible = round.turns.filter((past) => past.revealed || (side === me && past.entries[side].prompt));

  return (
    <section aria-label={`Spieler ${side}`} className={`grid min-h-0 min-w-0 gap-2 ${testing
      ? "grid-rows-[auto_minmax(0,1fr)_minmax(0,0.3fr)]"
      : sabotage && side === me && timer && !turn.revealed
        ? "grid-rows-[auto_auto_minmax(0,1fr)_minmax(0,0.6fr)]" : "grid-rows-[auto_minmax(0,1fr)_minmax(0,0.6fr)]"}`}>
      <PlayerCard name={`${side} · ${player?.name ?? ""}${me === side ? " (Sie)" : ""}`}
        status={building || !turn.revealed ? "in-game" : "online"} statusLabel={status}>
        <div className="flex max-w-2/3 flex-wrap justify-end gap-1">
          {turn.entries[side].poweredUp && <Badge>Power-up aktiv</Badge>}
          {items.filter((item) => affected(turn, side, item)).map((item) => (
            <Badge key={item} variant="secondary">{item === "Power-up" ? "Power-up vorgemerkt" : item}</Badge>
          ))}
        </div>
        {timer && (
          <CooldownIndicator className="size-10 rounded-full" label={`Restzeit ${player?.name ?? side}`}
            remaining={submitted ? 0 : timer.remaining} duration={timer.duration}
            showValue={false} sweep="elapsed" sweepClassName="bg-primary">
            {submitted ? <Check /> : <Timer />}
          </CooldownIndicator>
        )}
        {player && !testing && <div className="relative"><Inventory player={player} usable={side === me && !!timer} round={round} submitted={roomSubmitted} now={now} send={send}
          onSabotage={() => setSabotage(!sabotage)} />
          <LootDrop key={turn.deadline} item={turn.reward?.side === side ? turn.reward.item : undefined} className="absolute top-full right-0 z-10 mt-2 w-48" /></div>}
        <CurrencyCounter amount={wins} label="Siege" icon={<Trophy />} locale="de-DE" />
      </PlayerCard>
      {player && sabotage && side === me && timer && !turn.revealed && (
        <SabotageForm key={turn.deadline} player={player} round={round} submitted={roomSubmitted} now={now} send={send}
          onDone={() => setSabotage(false)} />
      )}

      <WebPreview data-crit-surface className="relative overflow-hidden">
        <WebPreviewBody srcDoc={preview ?? ""} title={`Vorschau ${side}`} referrerPolicy="no-referrer" />
        {!preview && !building && <EmptyPreview own={side === me} name={name} />}
      </WebPreview>

      <div data-crit-surface className="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-muted [background-image:radial-gradient(color-mix(in_oklch,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:14px_14px]">
      <Conversation aria-label={`Chat ${side}`} initial="instant" resize="instant" className="min-h-0 flex-1">
        <ConversationContent className="gap-3">
          {visible.length === 0 && spiedText === undefined && !maskedText && (
            side === me ? <OwnEmptyChat /> : <OpponentEmptyChat name={name} />
          )}
          {visible.map((past) => {
            const entry = past.entries[side];
            const live = past === turn && building;
            const reply = entry.agentReply || (live ? draft?.reply : undefined);
            return (
              <div key={past.number} className="grid gap-2">
                <ChatDivider>Zug {past.number}</ChatDivider>
                <Message from="user">
                  <MessageContent className="gap-0.5">
                    <p className="whitespace-pre-wrap wrap-anywhere">{entry.prompt ?? "Keine Abgabe"}</p>
                    {entry.prompt && <span className="self-end text-[10px] opacity-70">{past.revealed ? "aufgedeckt ✓✓" : "abgegeben ✓"}</span>}
                  </MessageContent>
                </Message>
                {past.revealed && entry.prompt && (
                  <Message from="assistant">
                    <MessageContent>
                      <span className="flex items-center gap-1 text-xs font-semibold text-primary"><Bot className="size-3.5" />Agent
                        {entry.html && <Badge variant="secondary" className="ml-auto">Version {past.number}</Badge>}</span>
                      <Reasoning isStreaming={live} defaultOpen={false}>
                        <ReasoningTrigger getThinkingMessage={thinking} />
                        <ReasoningContent>{buildTrace(entry, draft, live)}</ReasoningContent>
                      </Reasoning>
                      {reply && <MessageResponse skipHtml>{reply}</MessageResponse>}
                    </MessageContent>
                  </Message>
                )}
              </div>
            );
          })}
          {spiedText !== undefined ? (
            <Message from="user">
              <MessageContent>
                <Badge variant="outline">Spion · {submitted ? "Abgegeben" : expired ? "Zeit abgelaufen" : "Live"}</Badge>
                <p className="whitespace-pre-wrap wrap-anywhere">{spiedText || "Warten auf die ersten Zeichen …"}</p>
              </MessageContent>
            </Message>
          ) : maskedText && (
            <Message from="user" aria-live="off">
              <MessageContent>
                <p aria-hidden="true" className="wrap-anywhere whitespace-pre-wrap blur-[4px] select-none">{maskedText}</p>
                <span className="flex items-center gap-2 self-end text-[10px] opacity-70">
                  {!submitted && !expired && <TypingDots />}
                  {submitted ? "abgegeben ✓" : expired ? "Zeit abgelaufen" : "tippt"} · {maskedText.length} Zeichen
                </span>
              </MessageContent>
            </Message>
          )}
        </ConversationContent>
        <ConversationScrollButton />
        <FollowLatest version={`${turn.deadline}:${turn.revealed}:${building}:${!!round.verdict}:${spiedText?.length}`} />
      </Conversation>
      {composer && <div className="border-t bg-card p-2">{composer}</div>}
      </div>
    </section>
  );
}
