import type { Game, Round, Side, Task, Turn, Verdict } from "../../shared/game.ts";
import { deadlineFor, target } from "../../shared/items.ts";
import { tasksById } from "./tasks.ts";

const turnsPerRound = 3;
const winsToFinish = 2;

function newTurn(number: number, now: number): Turn {
  return {
    number,
    deadline: now + 60_000,
    revealed: false,
    uses: [],
    entries: { A: { side: "A" }, B: { side: "B" } },
  };
}

function newRound(number: number, taskId: Task["id"], now: number): Round {
  if (!tasksById.has(taskId)) throw new Error("Unknown task");
  return { number, taskId, turns: [newTurn(1, now)] };
}

export function createGame(taskId: string, now = Date.now()): Game {
  return {
    scoreA: 0,
    scoreB: 0,
    currentRoundNumber: 1,
    status: "playing",
    rounds: [newRound(1, taskId, now)],
  };
}

export function startNextRound(game: Game, taskId: string, now = Date.now()): void {
  if (game.status !== "between-rounds") throw new Error("Cannot start another round");
  if (game.rounds.some((round) => round.taskId === taskId)) throw new Error("Task already played");

  const round = newRound(game.currentRoundNumber + 1, taskId, now);
  game.rounds.push(round);
  game.currentRoundNumber = round.number;
  game.status = "playing";
}

export function submitPrompt(turn: Turn, side: Side, prompt: string, now = Date.now()): boolean {
  const entry = turn.entries[side];
  if (turn.revealed || now >= deadlineFor(turn, side) || entry.prompt !== undefined || !prompt.trim()) {
    return false;
  }
  entry.prompt = prompt;
  turn.firstSubmitter ??= side;
  return true;
}

/** A submitted side no longer holds the other player's clock open. */
export function revealAt(turn: Turn) {
  return Math.max(...Object.values(turn.entries).map((entry) =>
    entry.prompt === undefined ? deadlineFor(turn, entry.side) : 0,
  ));
}

/** Only submitted entries need an agent call. A repeated timer must not dispatch them again. */
export function revealPrompts(turn: Turn, now = Date.now()) {
  if (turn.revealed || now < revealAt(turn)) return [];
  turn.revealed = true;
  turn.revealedAt = now;
  for (const use of turn.uses) {
    const entry = turn.entries[target(use)];
    if (use.item === "Sabotage" && entry.prompt) entry.prompt += "\n" + use.text;
  }
  return Object.values(turn.entries).flatMap(({ side, prompt }) =>
    prompt === undefined ? [] : [{ side, prompt }],
  );
}

export function recordBuild(turn: Turn, side: Side, agentReply: string, html: string | undefined): void {
  const entry = turn.entries[side];
  if (!turn.revealed || entry.prompt === undefined || entry.agentReply !== undefined) {
    throw new Error("No pending build for this seat");
  }
  entry.agentReply = agentReply;
  // A failed attempt settles the turn without replacing the last working page.
  if (html !== undefined) entry.html = html;
}

export function latestHtml(round: Round, side: Side): string | undefined {
  return round.turns.findLast((turn) => turn.entries[side].html !== undefined)?.entries[side].html;
}

/** Only public requirements and working documents may reach the Game Master. */
export function roundBrief(round: Round) {
  return {
    task: tasksById.get(round.taskId)!,
    constraints: round.turns.flatMap((turn) => turn.constraint ? [turn.constraint] : []),
    a: latestHtml(round, "A"),
    b: latestHtml(round, "B"),
  };
}

export type RoundBrief = ReturnType<typeof roundBrief>;

function isComplete(turn: Turn): boolean {
  return turn.revealed && Object.values(turn.entries).every(
    (entry) => entry.prompt === undefined || entry.agentReply !== undefined,
  );
}

export function startNextTurn(round: Round, now = Date.now(), constraint?: string): void {
  if (round.turns.length >= turnsPerRound || !isComplete(round.turns.at(-1)!)) {
    throw new Error("Cannot start another turn");
  }
  round.turns.push({ ...newTurn(round.turns.length + 1, now), constraint });
}

export function recordVerdict(game: Game, roundNumber: number, verdict: Verdict): boolean {
  const round = game.rounds[roundNumber - 1];
  if (roundNumber !== game.currentRoundNumber || round.verdict) return false;
  if (round.turns.length !== turnsPerRound || !round.turns.every(isComplete)) {
    throw new Error("Round is incomplete");
  }

  round.verdict = verdict;
  if (verdict.winnerSide === "A") game.scoreA++;
  else game.scoreB++;
  game.status = Math.max(game.scoreA, game.scoreB) === winsToFinish ? "finished" : "between-rounds";
  return true;
}
