import assert from "node:assert/strict";
import { test } from "node:test";
import { createGame, submitPrompt } from "./game.ts";
import { challengeScore, sectors } from "../../shared/wheel.ts";
import { challengeWinner, spinWheel } from "./wheel.ts";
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

test("word chains continue after punctuation but cannot farm points from repeated words", () => {
  const turn = createGame(firstTask, 0).rounds[0].turns[0];
  submitPrompt(turn, "A", "Anna Anna Anna Anna", 100);
  submitPrompt(turn, "B", "Auf! Feuer, Regen.", 200);
  assert.equal(challengeWinner({ rule: "Wortschlange", opensAt: 0 }, turn), "B");
  assert.equal(challengeScore("Wortschlange", "Auf! Feuer, Regen.").score, 3);
  assert.equal(challengeScore("Zungenbrecher", "Bunt blau BUNT bleich").score, 3);
  assert.equal(challengeScore("Echo-Kammer", "Krach, Dach, Bach").score, 3);
});

test("word lengths restart a staircase or alternating streak after a broken step", () => {
  assert.equal(challengeScore("Worttreppe", "zu am Ort wird alles").score, 4);
  assert.equal(challengeScore("Kurzschluss", "rot ist verboten und gefährlich").score, 4);
});

test("the secret must be spelled by consecutive initials, even in the middle of a prompt", () => {
  assert.equal(challengeScore("Geheimcode", "Jetzt: Clowns haben Angst ohne Schuhe!").score, 5);
  assert.equal(challengeScore("Geheimcode", "Clowns haben große Angst ohne Schuhe").score, 2);
});

test("decorating or capitalizing the same word twice does not earn another point", () => {
  assert.equal(challengeScore("Emoji-Sandwich", "⭐Test⭐ 🥪TEST🥪 🐱Klick🔥 🐱 Leer 🔥").score, 2);
  assert.equal(challengeScore("Doppelagent", "Rolle rollen rolle wippen").score, 3);
});

test("a spin cannot repeat any challenge already played in the match", () => {
  const game = createGame(firstTask, 0);
  const round = game.rounds[0];
  const last = sectors.at(-1)!;
  round.turns = sectors.slice(0, -1).map((rule) => ({ ...round.turns[0], wheel: { rule, opensAt: 0 } }));
  assert.equal(spinWheel(1000, game).rule, last);
});
