import assert from "node:assert/strict";
import { test } from "node:test";
import { createGame, submitPrompt } from "./game.ts";
import { challengeWinner } from "./wheel.ts";
import { tasksById } from "./tasks.ts";

const [firstTask] = tasksById.keys();

test("equal distances from 20 words reward the first valid submission", () => {
  const turn = createGame(firstTask, 0).rounds[0].turns[0];
  submitPrompt(turn, "A", " ", 100);
  submitPrompt(turn, "B", "blau  \n".repeat(21), 200);
  submitPrompt(turn, "A", "rot ".repeat(19), 300);
  assert.equal(challengeWinner({ rule: "Punktlandung", opensAt: 0 }, turn), "B");
});

test("fewer E characters win even if both prompts contain one", () => {
  const turn = createGame(firstTask, 0).rounds[0].turns[0];
  submitPrompt(turn, "A", "Eine Uhr", 100);
  submitPrompt(turn, "B", "Bild mit Farbe", 200);
  assert.equal(challengeWinner({ rule: "Wenig E", opensAt: 0 }, turn), "B");
});

test("a missed deadline cannot win by having the shortest prompt", () => {
  const turn = createGame(firstTask, 0).rounds[0].turns[0];
  const wheel = { rule: "Kurz & knapp", opensAt: 0 } as const;
  assert.equal(challengeWinner(wheel, turn), undefined);
  submitPrompt(turn, "A", "Eine Uhr", 100);
  assert.equal(challengeWinner(wheel, turn), "A");
});
