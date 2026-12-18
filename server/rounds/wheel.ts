import { randomInt } from "node:crypto";
import type { Side, Turn } from "../../shared/game.ts";
import { eCount, sectors, wordCount, type Wheel } from "../../shared/wheel.ts";

export function spinWheel(opensAt: number): Wheel {
  return { opensAt, rule: sectors[randomInt(sectors.length)] };
}

/** Compare original submissions before sabotage. Submission order breaks ties. */
export function challengeWinner(wheel: Wheel, turn: Turn): Side | undefined {
  const a = turn.entries.A.prompt;
  const b = turn.entries.B.prompt;
  if (!a || !b) return turn.firstSubmitter;

  function distance(text: string) {
    switch (wheel.rule) {
      case "Kurz & knapp": return [...text].length;
      case "Punktlandung": return Math.abs(wordCount(text) - 20);
      case "Wenig E": return eCount(text);
      case "Blitzrunde": return 0;
    }
  }
  const difference = distance(a) - distance(b);
  if (difference === 0) return turn.firstSubmitter;
  return difference < 0 ? "A" : "B";
}
