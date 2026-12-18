/** "Echt KI?" — everyone fakes the AI's answer, then tries to spot the real one. */

export const maxWords = 12;
export const maxPlayers = 8;
export const bluffRounds = 5;
export const writeMs = 45_000;
export const voteMs = 20_000;
export const revealMs = 12_000;
/** Voting always offers at least this many options; AI decoys fill the gap. */
export const minOptions = 4;

export const points = { truth: 1000, fooled: 500, decoy: -250 } as const;

export type BluffPhase = "lobby" | "writing" | "voting" | "reveal" | "final";

export interface BluffPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  /** Writing: answer handed in. Voting: vote cast. */
  done: boolean;
}

export interface BluffQuestion {
  prompt: string;
  persona?: { name: string; emoji: string };
}

export interface BluffOption {
  id: string;
  text: string;
}

export interface RevealedOption extends BluffOption {
  kind: "truth" | "player" | "decoy";
  /** Player ids that wrote this text. */
  authors: string[];
  voters: string[];
}

export interface BluffState {
  code: string;
  phase: BluffPhase;
  hostId: string;
  you: string;
  players: BluffPlayer[];
  round: number;
  rounds: number;
  deadline?: number;
  question?: BluffQuestion;
  /** Own answer while writing, so a reload shows it again. */
  answer?: string;
  /** True once the deadline passed but the AI answer is not back yet. */
  waiting?: boolean;
  options?: BluffOption[];
  /** Option id of the own vote. */
  vote?: string;
  /** Option id of the own answer while voting. */
  mine?: string;
  reveal?: { options: RevealedOption[]; gains: Record<string, number> };
}

export type BluffClientMessage =
  | { type: "create"; name: string }
  | { type: "join"; code: string; name: string }
  | { type: "resume"; code: string; token: string }
  | { type: "start" }
  | { type: "answer"; text: string }
  | { type: "vote"; option: string }
  | { type: "next" }
  | { type: "leave" };

export type BluffServerMessage =
  | { type: "hello"; live: boolean }
  | { type: "rooms"; rooms: { code: string; host: string; players: number }[] }
  | { type: "seat"; code: string; token: string }
  | { type: "state"; state: BluffState; now: number }
  | { type: "error"; message: string }
  | { type: "closed"; message: string };

/** Same cleanup for every answer so formatting never gives the AI away. */
export function normalizeAnswer(text: string) {
  return text
    .replace(/[„“”"«»‚‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?…;:,\s]+$/u, "")
    .toLowerCase()
    .split(" ")
    .slice(0, maxWords)
    .join(" ");
}

export function countWords(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function words(text: string) {
  return new Set(normalizeAnswer(text).replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter((word) => word.length > 2));
}

/** True when a fake is basically the real answer. */
export function tooClose(fake: string, truth: string) {
  const a = words(fake);
  const b = words(truth);
  if (normalizeAnswer(fake) === normalizeAnswer(truth)) return true;
  if (!a.size || !b.size) return false;
  const shared = [...a].filter((word) => b.has(word)).length;
  return shared / new Set([...a, ...b]).size >= 0.6;
}
