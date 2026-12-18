import type { Entry, Task } from "./game.ts";

export const minPlayers = 3;
export const maxPlayers = 10;

export type RoyalePhase = "lobby" | "prompt" | "building" | "showcase" | "vote" | "runoff" | "results" | "finished";
export type RoyaleEntry = Pick<Entry, "prompt" | "agentReply" | "html">;
export type RoyalePlayer = {
  id: number;
  name: string;
  wins: number;
  ready: boolean;
  offline: boolean;
  submitted: boolean;
  building: boolean;
};

export type RoyaleState = {
  type: "royale";
  code: string;
  me: number | "viewer";
  players: RoyalePlayer[];
  phase: RoyalePhase;
  now: number;
  deadline?: number;
  round: number;
  champions?: { id: number; name: string }[];
  task?: Task;
  chat: Pick<RoyaleEntry, "prompt" | "agentReply">[];
  preview?: string;
  draft?: { reply: string; html?: string; progress?: string };
  // Build indices are assigned only after shuffling and stay stable through the vote.
  showing: number;
  buildCount: number;
  ownBuild?: number;
  builds: { index: number; html: string }[];
  voteLimit: number;
  voted: boolean;
  results?: { index: number; id: number; author: string; votes: number; runoff?: number }[];
  winner?: number;
  byLot?: boolean;
  winningPrompts?: (string | null)[];
};
