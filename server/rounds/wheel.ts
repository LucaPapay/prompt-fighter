import { randomInt } from "node:crypto";
import type { Side, Turn } from "../../shared/game.ts";
import { isMine, sectors, wordCount, type Wheel } from "../../shared/wheel.ts";

export function spinWheel(opensAt: number): Wheel {
  const rule = sectors[randomInt(sectors.length)];
  if (isMine(rule)) {
    return { opensAt, rule, target: randomInt(2) ? "A" : "B" };
  }
  return { opensAt, rule };
}

/** Compare the players' original submissions before any sabotage is appended. */
export function challengeWinner(wheel: Wheel, turn: Turn): Side | undefined {
  if (wheel.target) return;
  const a = turn.entries.A.prompt;
  const b = turn.entries.B.prompt;
  if (wheel.rule === "Blitzrunde") return turn.firstSubmitter;
  if (wheel.rule === "Ohne E") {
    const qualifiesA = !!a && !/[eE]/.test(a);
    const qualifiesB = !!b && !/[eE]/.test(b);
    if (qualifiesA === qualifiesB) return;
    return qualifiesA ? "A" : "B";
  }
  if (!a) return b ? "B" : undefined;
  if (!b) return "A";
  const distance = (text: string) => wheel.rule === "Kurz & knapp"
    ? [...text].length : Math.abs(wordCount(text) - 20);
  const difference = distance(a) - distance(b);
  if (difference === 0) return;
  return difference < 0 ? "A" : "B";
}
