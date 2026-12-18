import type { Wheel } from "./wheel.ts";

export type RoomCode = string;
export type Side = "A" | "B";

export const winsToFinish = 3;
export const maxRounds = 2 * winsToFinish - 1;

export const items = ["Spion", "Sabotage", "Zeitdruck", "Zeitpolster", "Power-up"] as const;
export type Item = typeof items[number];

export interface ItemUse {
  by: Side;
  item: Item;
  text?: string;
  deadline?: number;
}

export interface Player {
  side: Side;
  name: string;
  ready: boolean;
  inventory: Item[];
  powerUpPending?: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
}

export interface Entry {
  side: Side;
  prompt?: string;
  poweredUp?: boolean;
  agentReply?: string;
  html?: string;
}

export interface Turn {
  number: number;
  /** Original deadline, also used to identify the turn. Items never change it. */
  deadline: number;
  revealed: boolean;
  /** Server time of the reveal so reconnecting clients do not replay old reward popups. */
  revealedAt?: number;
  uses: ItemUse[];
  firstSubmitter?: Side;
  wheel?: Wheel;
  reward?: { side: Side; item: Item };
  entries: Record<Side, Entry>;
}

export interface Verdict {
  winnerSide: Side;
  reason: string;
  appFeedback?: Record<Side, string>;
  promptFeedback?: Record<Side, string>;
}

export interface Round {
  number: number;
  taskId: Task["id"];
  turns: Turn[];
  verdict?: Verdict;
}

export interface Game {
  scoreA: number;
  scoreB: number;
  currentRoundNumber: number;
  status: "playing" | "between-rounds" | "finished";
  rounds: Round[];
}

export interface Room {
  code: RoomCode;
  players: [Player, Player?];
  game?: Game;
}
