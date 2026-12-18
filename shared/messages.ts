import type { Room, Side, Task } from "./game.ts";

export type LobbyRoom = { code: string; host: string; guest?: string };

export type Command =
  | { type: "create"; name: string }
  | { type: "join"; name: string; code: string }
  | { type: "watch"; code: string }
  | { type: "leave" }
  | { type: "ready" }
  | { type: "prompt"; text: string; deadline: number };

export type Snapshot = {
  type: "state";
  side: Side | "viewer";
  room: Room & { submitted: Record<Side, boolean>; opponentSubmitted: boolean };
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
  | { type: "rooms"; rooms: LobbyRoom[] }
  | { type: "hello"; live: boolean; turnSeconds: number }
  | { type: "error"; message: string }
  | { type: "closed"; message: string };
