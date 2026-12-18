import type { RoyaleState } from "./royale.ts";
import type { Item, Room, Side, Task } from "./game.ts";
import type { GameSummary, ReplayTurn } from "./replay.ts";

export type LobbyRoom = { code: string; host: string; guest?: string; royale?: { count: number; started: boolean } };

export type Typing = { type: "typing"; deadline: number; length: number };

export type Command =
  | { type: "resume"; code: string; token: string }
  | { type: "history"; gameId?: number }
  | { type: "create"; name: string; mode?: "duel" | "royale" }
  | { type: "join"; name: string; code: string }
  | { type: "watch"; code: string }
  | { type: "leave" }
  | { type: "ready" }
  | { type: "start" }
  | { type: "skip"; deadline: number }
  | { type: "vote"; deadline: number; choices: number[] }
  | { type: "item"; item: Item; deadline: number; text?: string }
  | Typing
  | { type: "typing"; deadline: number; text: string }
  | { type: "prompt"; text: string; deadline: number };

export type ClientMessage = Command & { historyKey?: string };

export type Snapshot = {
  type: "state";
  side: Side | "viewer";
  room: Room & { submitted: Record<Side, boolean>; opponentSubmitted: boolean };
  task?: Task;
  now: number;
  turnMs: number;
  playtestUntil?: number;
  nextRoundAt?: number;
  roundTitles?: string[];
  offline: Side[];
};

export type Draft = {
  type: "draft";
  progress?: string;
  side: Side;
  deadline: number;
  reply: string;
  html?: string;
};

export type ServerMessage =
  | { type: "seat"; code: string; token: string }
  | { type: "history"; games: GameSummary[] }
  | { type: "replay"; gameId: number; turns: ReplayTurn[] }
  | { type: "history-error"; message: string }
  | Draft
  | Typing
  | { type: "spy"; deadline: number; text: string }
  | Snapshot
  | RoyaleState
  | { type: "rooms"; rooms: LobbyRoom[] }
  | { type: "hello"; live: boolean; turnSeconds: number }
  | { type: "error"; message: string }
  | { type: "closed"; message: string };
