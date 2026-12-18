import { randomInt } from "node:crypto";
import type { Game, Side, Turn } from "../../shared/game.ts";
import { challengeScore, isEffect, sectors, type Wheel } from "../../shared/wheel.ts";

export function spinWheel(opensAt: number, game: Game): Wheel {
  const used = new Set(game.rounds.flatMap((round) => round.turns.map((turn) => turn.wheel?.rule)));
  const available = sectors.filter((rule) => !used.has(rule));
  return { opensAt, rule: available[randomInt(available.length)] };
}

/** Compare original submissions before sabotage. Submission order breaks ties. */
export function challengeWinner(wheel: Wheel, turn: Turn): Side | undefined {
  if (isEffect(wheel.rule)) return;
  const a = turn.entries.A.prompt;
  const b = turn.entries.B.prompt;
  if (!a || !b) return turn.firstSubmitter;

  const difference = challengeScore(wheel.rule, a).score - challengeScore(wheel.rule, b).score;
  if (difference === 0) return turn.firstSubmitter;
  return difference > 0 ? "A" : "B";
}
