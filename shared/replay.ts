import type { Side, Verdict } from "./game.ts";

export type GameSummary = {
  id: number;
  startedAt: number;
  nameA: string;
  nameB: string;
  scoreA: number;
  scoreB: number;
};

export type ReplayTurn = Pick<Verdict, "reason" | "appFeedback" | "promptFeedback"> & {
  round: number;
  turn: number;
  title: string;
  description: string;
  requirement: string | null;
  winner: Side;
  promptA: string | null;
  promptB: string | null;
  htmlA: string | null;
  htmlB: string | null;
};

// A failed or missed turn keeps the previous build, but never one from an earlier round.
export function versionAt(turns: ReplayTurn[], current: ReplayTurn, side: Side) {
  return turns.findLast((t) => t.round === current.round && t.turn <= current.turn && t[`html${side}`]);
}
