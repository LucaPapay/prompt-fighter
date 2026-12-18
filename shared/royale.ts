import type { Entry, Task } from "./game.ts";

export const minPlayers = 3;
export const maxPlayers = 10;

export const royaleRounds = 5;
export const royaleRules = {
  Blitzrunde: "Die erste gültige Abgabe bringt 2 Punkte.",
  Schlusslicht: "Die letzte gültige Abgabe kostet 2 Punkte.",
  Einzigartig: "Ein Wort mit einem anderen Prompt gemeinsam? Einmalig −1 Punkt.",
  "Kurz & knapp": "Der kürzeste Prompt erhält 2 Punkte. Leerzeichen zählen mit.",
  Punktlandung: "Am nächsten an 20 Wörtern? +2 Punkte.",
  "Verbotener Buchstabe": "Ein E oder e im Prompt kostet einmalig 1 Punkt.",
  Gleichgesinnt: "Ein Wort aus den meisten Prompts bringt 1 Punkt. Mindestens zwei Personen müssen es verwenden.",
};
export type RoyaleRule = keyof typeof royaleRules;
export const royaleSectors = Object.keys(royaleRules) as RoyaleRule[];
export type RoyaleWheel = { opensAt: number; rule: RoyaleRule };

export type RoyalePhase = "lobby" | "prompt" | "building" | "showcase" | "vote" | "runoff" | "results" | "finished";
export type RoyaleEntry = Pick<Entry, "prompt" | "agentReply" | "html">;
export type RoyalePlayer = {
  id: number;
  name: string;
  points: number;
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
  wheel?: RoyaleWheel;
  champion?: number;
  task?: Task;
  chat: Pick<RoyaleEntry, "prompt" | "agentReply">[];
  preview?: string;
  draft?: { reply: string; html?: string; progress?: string };
  // Build indices are assigned only after shuffling and stay stable through the vote.
  showing: number;
  buildCount: number;
  ownBuild?: number;
  builds: { index: number; html: string; taskTitle?: string }[];
  voteLimit: number;
  voted: boolean;
  results?: {
    id: number;
    name: string;
    index?: number;
    votes: number;
    bonus: number;
    detail?: string;
    points: number;
    runoff?: number;
    winningPrompt?: string;
  }[];
  byLot?: boolean;
};
