import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { versionAt } from "../../shared/replay.ts";
import type { Game } from "../../shared/game.ts";
import { createRoom, joinRoom } from "../rooms/rooms.ts";
import {
  createGame, recordBuild, recordVerdict, revealPrompts, startNextRound, startNextTurn, submitPrompt,
} from "../rounds/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import { openStore } from "./store.ts";

const [firstTask, secondTask] = tasksById.keys();

function winRound(game: Game) {
  const round = game.rounds.at(-1)!;
  for (let n = 1; n <= 3; n++) {
    const turn = round.turns.at(-1)!;
    revealPrompts(turn, turn.deadline);
    if (turn.entries.A.prompt) recordBuild(turn, "A", "Fertig", "<p>10. Stock</p>");
    if (n < 3) startNextTurn(round, turn.deadline + 1, n === 1 ? "Eine Abkürzung" : "Ein Umweg");
  }
  recordVerdict(game, round.number, { winnerSide: "A", reason: "Einzige Lösung." });
}

test("a rematch and a reused code cannot overwrite earlier prompts, builds or scores on disk", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "prompt-fighter-"));
  const file = join(dir, "duels.sqlite");
  const store = openStore(file);
  const room = createRoom("ABC123", "Ada");
  const session = store.startRoom(room);
  joinRoom(room, "Ben");
  room.game = createGame(firstTask, 0);
  submitPrompt(room.game.rounds[0].turns[0], "A", "Zum 10. Stock", 1);
  session.save(room);

  winRound(room.game);
  startNextRound(room.game, secondTask);
  submitPrompt(room.game.rounds[1].turns[0], "A", "Start", Date.now());
  winRound(room.game);
  session.save(room);
  session.save(room);
  room.game = createGame(firstTask);
  session.save(room);
  session.close();
  store.close();

  const reopened = openStore(file);
  t.after(() => {
    reopened.close();
    rmSync(dir, { recursive: true });
  });
  const reused = reopened.startRoom(createRoom("ABC123", "Cara"));
  assert.notEqual(reused.id, session.id);
  const rows = reopened.history(session.id);
  assert.equal(new Set(rows.map((r) => r.game_id)).size, 2);
  const first = rows[0];
  assert.equal(first.name, "Ada");
  assert.equal(first.prompt, "Zum 10. Stock");
  assert.equal(first.html, "<p>10. Stock</p>");
  assert.equal(first.score_a, 2);
  assert.equal(first.winner_side, "A");
  assert.equal(first.status, "finished");
  assert.ok(first.closed_at);
  assert.equal(rows.at(-1)?.score_a, 0);
  assert.equal(rows.at(-1)?.html, null);
});

test("both profiles can revisit a completed match without exposing a private rematch or another room", (t) => {
  const store = openStore(":memory:");
  t.after(() => store.close());
  const room = createRoom("ABC123", "Ada");
  const session = store.startRoom(room);
  session.historyHashes.A = "ada";
  joinRoom(room, "Ben");
  session.historyHashes.B = "ben";
  room.game = createGame(firstTask);
  submitPrompt(room.game.rounds[0].turns[0], "A", "Zum 10. Stock");
  session.save(room);
  const id = Number(store.history(session.id)[0].game_id);
  assert.deepEqual(store.replay("ada", id), []);
  winRound(room.game);
  const review = room.game.rounds[0].verdict!;
  review.appFeedback = { A: "Fahrstuhl funktioniert.", B: "Keine App." };
  review.promptFeedback = { A: "Klares Ziel.", B: "Keine Abgabe." };
  startNextRound(room.game, secondTask);
  winRound(room.game);
  session.save(room);
  room.game = createGame(firstTask);
  submitPrompt(room.game.rounds[0].turns[0], "B", "Noch geheim");
  session.save(room);

  const games = store.finishedGames("ben");
  assert.deepEqual(games.map((g) => g.id), [id]);
  assert.equal(games[0].scoreA, 2);
  const turns = store.replay("ada", id);
  assert.deepEqual(turns, store.replay("ben", id));
  assert.deepEqual(turns.map((t) => [t.round, t.turn]), [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3]]);
  assert.deepEqual(turns.slice(0, 3).map((t) => t.requirement), [null, "Eine Abkürzung", "Ein Umweg"]);
  assert.equal(turns[2].reason, "Einzige Lösung.");
  assert.equal(turns[2].appFeedback?.A, "Fahrstuhl funktioniert.");
  assert.equal(turns[2].promptFeedback?.B, "Keine Abgabe.");
  assert.equal(turns[3].appFeedback, undefined);
  assert.equal(turns[0].promptA, "Zum 10. Stock");
  assert.equal(turns[0].htmlA, "<p>10. Stock</p>");
  assert.equal(turns[1].promptA, null);
  assert.equal(versionAt(turns, turns[1], "A")?.htmlA, "<p>10. Stock</p>");
  assert.equal(versionAt(turns, turns[3], "A"), undefined);
  assert.doesNotMatch(JSON.stringify(turns), /Noch geheim/);
  assert.deepEqual(store.finishedGames("cara"), []);
  assert.deepEqual(store.replay("cara", id), []);
});

test("a failed verdict write cannot award a win without its explanation", (t) => {
  const store = openStore(":memory:");
  t.after(() => store.close());
  const room = createRoom("ABC123", "Ada");
  joinRoom(room, "Ben");
  room.game = createGame(firstTask, 0);
  submitPrompt(room.game.rounds[0].turns[0], "A", "Zum 10. Stock", 1);
  const session = store.startRoom(room);
  winRound(room.game);
  const verdict = room.game.rounds[0].verdict!;
  // Simulate an interrupted write after the game score has been updated.
  verdict.winnerSide = "invalid" as typeof verdict.winnerSide;
  assert.throws(() => session.save(room), /CHECK constraint/);
  const previous = store.history(session.id)[0];
  assert.equal(previous.score_a, 0);
  assert.equal(previous.revealed, 0);
  assert.equal(previous.prompt, "Zum 10. Stock");
  assert.equal(previous.html, null);

  verdict.winnerSide = "A";
  session.save(room);
  assert.equal(store.history(session.id)[0].score_a, 1);
});
