import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAnswer, tooClose, type BluffServerMessage, type BluffState } from "../../shared/bluff.ts";
import { buildOptions, createBluffRoom, scoreRound } from "./room.ts";

test("normalizes answers so formatting gives nothing away", () => {
  assert.equal(normalizeAnswer("  „Frisch gemahlene Bohnen!“ "), "frisch gemahlene bohnen");
  assert.equal(normalizeAnswer("eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn").split(" ").length, 12);
});

test("flags fakes that are basically the truth", () => {
  assert.ok(tooClose("Frisch gemahlene Bohnen und heißes Wasser", "frisch gemahlene Bohnen und Wasser"));
  assert.ok(!tooClose("ein Toaster mit WLAN", "frisch gemahlene Bohnen"));
});

test("fills up with decoys, merges duplicates and drops fakes too close to the truth", () => {
  const options = buildOptions("die wahrheit über kaffee", [
    { player: "a", text: "Mehr Zucker" },
    { player: "b", text: "mehr zucker." },
    { player: "c", text: "Die Wahrheit über Kaffee!" },
  ], ["erster köder", "zweiter köder"]);
  assert.equal(options.length, 4);
  assert.deepEqual(options.find((option) => option.kind === "player")?.authors, ["a", "b"]);
  assert.equal(options.filter((option) => option.kind === "decoy").length, 2);
});

test("scores truth, fooled players and decoys", () => {
  const options = buildOptions("wahr", [{ player: "a", text: "falsch" }], ["köder", "noch ein köder"]);
  const by = (kind: string) => options.find((option) => option.kind === kind)!;
  by("truth").voters.push("a");
  by("player").voters.push("b");
  by("decoy").voters.push("c");
  assert.deepEqual(scoreRound(options), { a: 1500, c: -250 });
});

test("plays a solo round against AI decoys", async () => {
  let state: BluffState | undefined;
  const errors: string[] = [];
  const room = createBluffRoom("SOLO", {
    timing: { writeMs: 1000, voteMs: 1000, revealMs: 1000 },
    generate: async () => ({ answer: "die echte antwort", decoys: ["köder eins", "köder zwei"] }),
    onChange() {},
    onClose() {},
  });
  const send = (message: BluffServerMessage) => {
    if (message.type === "state") state = message.state;
    if (message.type === "error") errors.push(message.message);
  };
  const { player } = room.join("Solo", send);
  assert.ok(player);
  room.handle(player, { type: "start" });
  assert.equal(state?.phase, "writing");
  await room.pending;
  assert.equal(room.handle(player, { type: "answer", text: "Die echte Antwort" }), "Zu nah an der echten Antwort. Schreib etwas anderes!");
  room.handle(player, { type: "answer", text: "Eine erfundene Antwort" });
  assert.equal(state?.phase, "voting");
  assert.equal(state?.options?.length, 4);
  const truth = state!.options!.find((option) => option.text === "die echte antwort")!;
  room.handle(player, { type: "vote", option: truth.id });
  assert.equal(state?.phase, "reveal");
  assert.equal(state?.players[0].score, 1000);
  room.close();
  assert.deepEqual(errors, []);
});
