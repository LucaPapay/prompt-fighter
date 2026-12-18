export type RoomCode = string;
export type Side = "A" | "B";

export interface Player {
  side: Side;
  name: string;
  ready: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
}

export interface Entry {
  side: Side;
  prompt?: string;
  agentReply?: string;
  html?: string;
}

export interface Turn {
  number: number;
  /** Server time in Unix milliseconds. */
  deadline: number;
  revealed: boolean;
  entries: Record<Side, Entry>;
}

export interface Verdict {
  winnerSide: Side;
  reason: string;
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
