import assert from "node:assert/strict";
import { test } from "node:test";
import type { Game, Side } from "../../shared/game.ts";
import { createRoom, joinRoom, roomForPlayer, startGame } from "../rooms/rooms.ts";
import {
  createGame, latestHtml, recordBuild, recordVerdict, revealPrompts,
  startNextRound, startNextTurn, submitPrompt,
} from "./game.ts";
import { tasksById } from "./tasks.ts";

const [firstTask, secondTask, thirdTask] = tasksById.keys();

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

test("a missed turn skips the agent while retaining the last successful build", () => {
  const round = createGame(firstTask, 0).rounds[0];
  const first = round.turns[0];
  submitPrompt(first, "A", "Show floor 1", 1);
  revealPrompts(first, 60_000);
  assert.throws(() => startNextTurn(round, 60_001));
  recordBuild(first, "A", "Done", "<p>1</p>");
  startNextTurn(round, 62_000);
  const second = round.turns[1];
  assert.equal(submitPrompt(second, "A", "Too late", 122_000), false);
  submitPrompt(second, "B", "Show floor 2", 121_999);
  assert.deepEqual(revealPrompts(second, 122_000), [{ side: "B", prompt: "Show floor 2" }]);
  assert.deepEqual(revealPrompts(second, 122_001), []);
  recordBuild(second, "B", "Done", "<p>2</p>");
  startNextTurn(round, 123_000);
  revealPrompts(round.turns[2], 183_000);
  assert.equal(latestHtml(round, "A"), "<p>1</p>");
  assert.equal(latestHtml(round, "B"), "<p>2</p>");
});

function winRound(game: Game, side: Side) {
  const round = game.rounds.at(-1)!;
  for (let i = 0; i < 3; i++) {
    const turn = round.turns[i];
    submitPrompt(turn, side, "Build", turn.deadline - 1);
    revealPrompts(turn, turn.deadline);
    recordBuild(turn, side, "Done", "<p>Done</p>");
    if (i < 2) startNextTurn(round, turn.deadline + 1);
  }
  recordVerdict(game, round.number, { winnerSide: side, reason: "Working build" });
}

test("a sweep ends the game after two rounds even with repeated jury callbacks", () => {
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
  assert.equal(game.status, "finished");
  assert.throws(() => startNextRound(game, thirdTask));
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
  assert.equal(game.status, "finished");
});
