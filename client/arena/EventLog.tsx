import type { Game, Player, Side } from "../../shared/game";
import { ChatLog, type ChatMessage } from "@/components/chat-log";

/** Match events derived from the game state: wheel rules, item uses, bonuses and round wins. */
export function EventLog({ game, player, me, className }: {
  game: Game;
  player: (side: Side) => Player | undefined;
  me?: Side;
  className?: string;
}) {
  const name = (side: Side) => player(side)?.name ?? side;
  const messages: ChatMessage[] = [];
  for (const round of game.rounds) {
    for (const turn of round.turns) {
      const key = `${round.number}-${turn.number}`;
      if (turn.wheel) {
        const target = turn.wheel.target;
        messages.push({ id: `${key}-wheel`, text: `Runde ${round.number}, Zug ${turn.number}: ${turn.wheel.rule}${target ? ` (Mine für ${name(target)})` : ""}` });
      }
      turn.uses.forEach((use, index) => messages.push({ id: `${key}-use-${index}`, sender: name(use.by), channel: "Item", text: `nutzt ${use.item}` }));
      if (turn.firstSubmitter) messages.push({ id: `${key}-first`, sender: name(turn.firstSubmitter), text: "gibt zuerst ab" });
      if (turn.reward) messages.push({ id: `${key}-reward`, sender: name(turn.reward.side), channel: "Bonus", text: `gewinnt ${turn.reward.item}` });
    }
    if (round.verdict) messages.push({ id: `${round.number}-verdict`, text: `Runde ${round.number}: ${name(round.verdict.winnerSide)} gewinnt` });
  }
  return <ChatLog aria-label="Spielverlauf" className={className} messages={messages} player={me ? name(me) : undefined} />;
}
