import type { Room, Side, Task } from "./game.ts";

export type Command =
  | { type: "create"; name: string }
  | { type: "join"; name: string; code: string }
  | { type: "leave" }
  | { type: "ready" }
  | { type: "prompt"; text: string; deadline: number };

export type Snapshot = {
  type: "state";
  side: Side;
  room: Room & { opponentSubmitted: boolean };
  task?: Task;
  now: number;
  turnMs: number;
};

export type Draft = {
  type: "draft";
  side: Side;
  deadline: number;
  reply: string;
  html?: string;
};

export type ServerMessage =
  | Draft
  | Snapshot
  | { type: "hello"; live: boolean; turnSeconds: number }
  | { type: "error"; message: string }
  | { type: "closed"; message: string };
