import assert from "node:assert/strict";
import { test } from "node:test";
import type { Game, Side } from "../../shared/game.ts";
import { createRoom, joinRoom, roomForPlayer, startGame } from "../rooms/rooms.ts";
import {
  createGame, latestHtml, recordBuild, recordVerdict, revealPrompts,
  startNextRound, submitPrompt,
} from "./game.ts";
import { tasksById } from "./tasks.ts";

const [firstTask, secondTask, thirdTask, fourthTask, fifthTask] = tasksById.keys();

test("the opponent sees only submission status until the shared deadline", () => {
  const room = createRoom("DUEL", "Ada");
  joinRoom(room, "Ben");
  room.players[0].ready = true;
  assert.throws(() => startGame(room, firstTask, 0));
  room.players[1]!.ready = true;
  startGame(room, firstTask, 0);
  const turn = room.game!.rounds[0].turns[0];
  assert.ok(submitPrompt(turn, "A", "Add a keypad", 12_000));
  assert.equal(submitPrompt(turn, "A", "Change it", 13_000), false);
  revealPrompts(turn, 59_999);
  const view = roomForPlayer(room, "B");
  assert.ok(view.opponentSubmitted);
  assert.doesNotMatch(JSON.stringify(view), /Add a keypad/);
  assert.equal(roomForPlayer(room, "A").game!.rounds[0].turns[0].entries.A.prompt, "Add a keypad");
  revealPrompts(turn, 60_000);
  assert.equal(roomForPlayer(room, "B").game!.rounds[0].turns[0].entries.A.prompt, "Add a keypad");
});

test("a missed deadline dispatches only the submitted build, once", () => {
  const turn = createGame(firstTask, 0).rounds[0].turns[0];
  submitPrompt(turn, "B", "Show floor 2", 59_999);
  assert.equal(submitPrompt(turn, "A", "Too late", 60_000), false);
  assert.deepEqual(revealPrompts(turn, 60_000), [{ side: "B", prompt: "Show floor 2" }]);
  assert.deepEqual(revealPrompts(turn, 60_001), []);
});

function winRound(game: Game, side: Side) {
  const round = game.rounds.at(-1)!;
  const turn = round.turns[0];
  submitPrompt(turn, side, "Build", turn.deadline - 1);
  revealPrompts(turn, turn.deadline);
  recordBuild(turn, side, "Done", "<p>Done</p>");
  recordVerdict(game, round.number, { winnerSide: side, reason: "Working build" });
}

test("a sweep ends the game after three rounds even with repeated jury callbacks", () => {
  const game = createGame(firstTask);
  const verdict = { winnerSide: "A", reason: "Working build" } as const;
  assert.throws(() => recordVerdict(game, 1, verdict));
  winRound(game, "A");
  recordVerdict(game, 1, verdict);
  assert.equal(game.scoreA, 1);
  startNextRound(game, secondTask);
  recordVerdict(game, 1, verdict);
  winRound(game, "A");
  assert.equal(game.scoreA, 2);
  assert.equal(game.status, "between-rounds");
  startNextRound(game, thirdTask);
  winRound(game, "A");
  assert.equal(game.scoreA, 3);
  assert.equal(game.status, "finished");
  assert.throws(() => startNextRound(game, fourthTask));
});

test("a split game needs a fresh third task and carries the score but no builds", () => {
  const game = createGame(firstTask);
  winRound(game, "A");
  startNextRound(game, secondTask);
  winRound(game, "B");
  assert.throws(() => startNextRound(game, firstTask));
  startNextRound(game, thirdTask);
  assert.equal(game.currentRoundNumber, 3);
  assert.equal(latestHtml(game.rounds[2], "B"), undefined);
  winRound(game, "B");
  assert.deepEqual([game.scoreA, game.scoreB], [1, 2]);
  startNextRound(game, fourthTask);
  winRound(game, "A");
  startNextRound(game, fifthTask);
  winRound(game, "B");
  assert.deepEqual([game.scoreA, game.scoreB], [2, 3]);
  assert.equal(game.status, "finished");
});
