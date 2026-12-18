import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { deadlineFor } from "../../shared/items.ts";
import { spinMs, resultMs, type Wheel } from "../../shared/wheel.ts";
import type { Item, Side } from "../../shared/game.ts";
import type { ServerMessage } from "../../shared/messages.ts";
import { latestHtml } from "../rounds/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import { openStore } from "../storage/store.ts";
import { createDuel } from "./duel.ts";
import { createRoom, joinRoom } from "./rooms.ts";

const finish = {
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 10, text: 10, reasoning: 0 },
  },
} as const;

const wheelMs = spinMs + resultMs;

const blitz = (opensAt: number): Wheel => ({ rule: "Blitzrunde", opensAt });

function startDuel(t: TestContext, jury?: MockLanguageModelV4, spin = blitz, master?: MockLanguageModelV4) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const room = createRoom("DUEL", "Ada");
  joinRoom(room, "Ben");
  const messages: ServerMessage[] = [];
  const builder = new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const input = JSON.stringify(prompt.at(-1));
      const body = input.includes("Blue") ? "<p>Blue</p>" : "<p>Red</p>";
      const javascript = input.includes("Broken") ? "function (" : "";
      const result = prompt.some((m) => m.role === "assistant")
        ? { reply: "OK", edits: [{ section: "body", find: "", replace: body }, { section: "javascript", find: "", replace: javascript }] }
        : { reply: "OK", body, css: "", javascript };
      return {
        stream: simulateReadableStream({
          initialDelayInMs: null,
          chunkDelayInMs: null,
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "1" },
            { type: "text-delta", id: "1", delta: JSON.stringify(result) },
            { type: "text-end", id: "1" },
            { type: "finish", ...finish },
          ],
        }),
      };
    },
  });
  const powerModel = new MockLanguageModelV4({ doStream: (options) => builder.doStream(options) });
  const masterModel = master ?? new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const constraint = JSON.stringify(prompt.at(-1)).includes("Rückspiegel")
        ? "Der Rückspiegel soll sich bei Nacht umstellen." : "Ich brauche einen Rückspiegel.";
      const idea = { constraint, alreadyInFirst: false, alreadyInSecond: false };
      return { content: [{ type: "text", text: JSON.stringify(idea) }], warnings: [], ...finish };
    },
  });
  const store = openStore(":memory:");
  const storage = store.startRoom(room);
  const duel = createDuel(room, () => {}, { model: builder, powerModel, masterModel, spin, judgeModel: jury, turnMs: 60_000, storage });
  t.after(() => {
    duel.close("A");
    store.close();
  });
  duel.seats.set("B", (message) => messages.push(message));
  duel.handle("A", { type: "ready" });
  duel.handle("B", { type: "ready" });
  const game = room.game!;
  const round = game.rounds[0];
  const current = () => room.game!.rounds.at(-1)!.turns.at(-1)!;
  function use(side: Side, item: Item, text?: string) {
    duel.handle(side, { type: "item", deadline: current().deadline, item, text });
  }
  function submit(side: Side, text: string) {
    duel.handle(side, { type: "prompt", deadline: current().deadline, text });
  }
  async function advance(ms: number) {
    t.mock.timers.tick(ms);
    await setImmediate();
  }
  async function finishRound(winner: Side) {
    await advance(current().deadline - Date.now());
    await advance(wheelMs + 60_000);
    await advance(wheelMs);
    submit(winner, "Blue");
    await advance(60_000);
    await advance(30_000);
  }
  return { duel, game, round, submit, use, current, builder, powerModel, messages, advance, finishRound, history: () => store.history(storage.id) };
}

// Most scenarios start at the moment the first prompt can be entered.
function play(...args: Parameters<typeof startDuel>) {
  const match = startDuel(...args);
  args[0].mock.timers.tick(wheelMs);
  return match;
}

test("only the second valid submission skips the countdown and the old timer cannot reveal the next turn", async (t) => {
  const { round, submit, messages, advance } = play(t, undefined, (opensAt) => ({ rule: "Blitzrunde", opensAt }));
  submit("A", "Blue");
  submit("B", " ");
  assert.doesNotMatch(JSON.stringify(messages), /Blue/);
  await advance(1000);
  submit("B", "Red");
  assert.ok(round.turns[0].revealed);
  await advance(0);
  assert.match(round.turns[0].entries.A.html!, /Blue/);
  assert.match(round.turns[0].entries.B.html!, /Red/);
  await advance(wheelMs);
  submit("B", "Blue");
  await advance(59_000);
  assert.equal(round.turns[1].revealed, false);
  await advance(1000);
  assert.equal(round.turns[1].entries.A.agentReply, undefined);
  assert.match(round.turns[1].entries.B.html!, /Blue/);
});

test("broken generated scripts leave the last good page intact while the other player advances", async (t) => {
  const { round, submit, advance } = play(t);
  submit("A", "Blue");
  submit("B", "Red");
  await advance(100);
  await advance(wheelMs);
  submit("A", "Broken");
  submit("B", "Blue");
  await advance(100);
  await advance(500);
  assert.match(round.turns[1].entries.A.agentReply!, /fehlgeschlagen/);
  assert.match(latestHtml(round, "A")!, /Blue/);
  assert.match(latestHtml(round, "B")!, /Blue/);
  assert.equal(round.turns.at(-1)!.number, 3);
});

test("one shared request follows both finished builds before the wheel starts and persists into the next request", async (t) => {
  const gate = Promise.withResolvers<void>();
  const first = "Zwei Freunde möchten sich eine Portion teilen.";
  const second = "Eine Hälfte muss auch ohne Zucker bestellbar sein.";
  const master = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      await gate.promise;
      const constraint = JSON.stringify(prompt.at(-1)).includes(first) ? second : first;
      const idea = { constraint, alreadyInFirst: false, alreadyInSecond: false };
      return { content: [{ type: "text", text: JSON.stringify(idea) }], warnings: [], ...finish };
    },
  });
  const { duel, current, submit, advance, messages, builder, history } = play(t, undefined, (opensAt) => ({ rule: "Blitzrunde", opensAt }), master);
  submit("A", "Blue SecretA");
  submit("B", "Red SecretB");
  await advance(7_000);
  assert.equal(current().number, 1);
  const request = JSON.stringify(master.doGenerateCalls[0].prompt);
  assert.match(request, /<p>Blue/);
  assert.match(request, /<p>Red/);
  assert.doesNotMatch(request, /SecretA|SecretB/);
  gate.resolve();
  await advance(0);
  assert.equal(current().deadline, Date.now() + wheelMs + 60_000);
  const state = messages.at(-1);
  assert.ok(state?.type === "state");
  assert.equal(state.room.game?.rounds[0].turns[1].constraint, first);
  const viewers: ServerMessage[] = [];
  duel.watch((m) => viewers.push(m));
  assert.ok(viewers[0].type === "state" && viewers[0].room.game?.rounds[0].turns[1].constraint === first);
  await advance(wheelMs);
  submit("A", "Red");
  await advance(60_000);
  assert.equal(current().constraint, second);
  assert.ok(!JSON.stringify(builder.doStreamCalls.at(-1)?.prompt).includes(first));
  assert.deepEqual(history().filter((row) => row.side === "A").map((row) => row.extra_requirement), [null, first, second]);
});

test("a repeated request is retried and an unavailable game master cannot strand the room", async (t) => {
  const duplicate = "Auch bei Dunkelheit muss der Weg erkennbar sein.";
  const result = { constraint: duplicate, alreadyInFirst: false, alreadyInSecond: false };
  const master = new MockLanguageModelV4({
    doGenerate: { content: [{ type: "text", text: JSON.stringify(result) }], warnings: [], ...finish },
  });
  const { advance, current } = play(t, undefined, undefined, master);
  await advance(60_000);
  assert.equal(current().constraint, duplicate);
  await advance(wheelMs + 60_000);
  await advance(500);
  assert.equal(current().number, 3);
  assert.ok(current().constraint && current().constraint !== duplicate);
});

test("an empty round has nothing to play and goes straight to the verdict", async (t) => {
  const { advance, game } = play(t);
  await advance(60_000);
  await advance(wheelMs + 60_000);
  await advance(wheelMs + 60_000);
  assert.equal(game.status, "between-rounds");
  assert.equal(game.scoreA + game.scoreB, 1);
});

test("a fast jury stays hidden for 30 seconds after the final builds and all three pairs survive the match", async (t) => {
  const jury = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const pair = JSON.stringify(prompt);
      const winner = pair.indexOf("Blue") < pair.indexOf("Red") ? "first" : "second";
      const result = { firstComplete: true, secondComplete: true, originality: winner, execution: "first", reason: "Blau gewinnt." };
      return { content: [{ type: "text", text: JSON.stringify(result) }], warnings: [], ...finish };
    },
  });
  const { duel, game, advance, submit, messages } = startDuel(t, jury);
  for (const winner of ["A", "B", "A"] as const) {
    await advance(wheelMs + 60_000);
    await advance(wheelMs + 60_000);
    await advance(wheelMs);
    submit("A", winner === "A" ? "Blue" : "Red");
    submit("B", winner === "B" ? "Blue" : "Red");
    await advance(0);
    const until = Date.now() + 30_000;
    const round = game.rounds.at(-1)!;
    assert.equal(jury.doGenerateCalls.length, round.number);
    duel.handle("A", { type: "ready" });
    duel.handle("B", { type: "ready" });
    await advance(29_999);
    const viewer: ServerMessage[] = [];
    const send = (message: ServerMessage) => viewer.push(message);
    duel.watch(send);
    duel.unwatch(send);
    const state = viewer[0];
    assert.ok(state.type === "state" && state.playtestUntil === until);
    assert.equal(state.room.game?.rounds.at(-1)?.verdict, undefined);
    assert.equal(state.nextRoundAt, undefined);
    await advance(1);
    assert.equal(round.verdict?.winnerSide, winner);
    if (game.status !== "finished") {
      duel.handle("A", { type: "ready" });
      duel.handle("B", { type: "ready" });
    }
  }
  const final = messages.at(-1);
  assert.ok(final?.type === "state" && final.room.game?.status === "finished");
  assert.equal(final.playtestUntil, undefined);
  const rounds = final.room.game.rounds;
  assert.deepEqual(final.roundTitles, rounds.map((r) => tasksById.get(r.taskId)?.title));
  for (const [index, round] of rounds.entries()) {
    assert.match(latestHtml(round, "A")!, index === 1 ? /Red/ : /Blue/);
    assert.match(latestHtml(round, "B")!, index === 1 ? /Blue/ : /Red/);
  }
});

test("a jury outage pauses the round with both builds and awards exactly one win on recovery", async (t) => {
  let available = false;
  const jury = new MockLanguageModelV4({
    doGenerate: async () => {
      if (!available) throw new Error("Offline");
      const result = { firstComplete: true, secondComplete: true, originality: "second", execution: "first", reason: "Alle Etagen sind erreichbar." };
      return { content: [{ type: "text", text: JSON.stringify(result) }], warnings: [], ...finish };
    },
  });
  const { game, round, submit, advance, messages } = play(t, jury);
  for (let turn = 1; turn <= 3; turn++) {
    await advance(turn === 1 ? 1000 : wheelMs + 1000);
    submit("A", "Blue");
    submit("B", "Red");
    await advance(0);
  }
  await advance(500);
  assert.equal(game.status, "playing");
  assert.equal(game.scoreA + game.scoreB, 0);
  assert.match(latestHtml(round, "A")!, /Blue/);
  assert.match(latestHtml(round, "B")!, /Red/);
  assert.equal(messages.at(-1)?.type, "error");
  const pair = JSON.stringify(jury.doGenerateCalls[0].prompt);
  await advance(15_000); // The jury is still offline at the first scheduled retry.
  await advance(15_000); // The playtest ends before the jury recovers.
  assert.equal(game.status, "playing");
  available = true;
  await advance(15_000);
  assert.equal(JSON.stringify(jury.doGenerateCalls.at(-1)!.prompt), pair);
  assert.equal(round.verdict?.winnerSide, pair.indexOf("Blue") > pair.indexOf("Red") ? "A" : "B");
  assert.equal(game.status, "between-rounds");
  assert.equal(game.scoreA + game.scoreB, 1);
});

test("viewers joining mid-turn see submission status but only receive prompts and drafts after reveal", async (t) => {
  const { duel, submit, advance } = play(t);
  submit("B", "Blue");
  const live: ServerMessage[] = [];
  duel.watch((message) => live.push(message));
  const initial = live[0];
  assert.ok(initial.type === "state" && initial.side === "viewer");
  assert.ok(initial.room.submitted.B);
  assert.doesNotMatch(JSON.stringify(live), /Blue/);
  submit("A", "Red");
  await advance(100);
  const reveal = live.find((m) => m.type === "state" && m.room.game?.rounds[0].turns[0].revealed);
  assert.ok(reveal && reveal.type === "state");
  assert.equal(reveal.room.game!.rounds[0].turns[0].entries.B.prompt, "Blue");
  assert.ok(live.some((m) => m.type === "draft" && m.side === "A" && m.html?.includes("Red")));
  assert.ok(live.some((m) => m.type === "draft" && m.side === "B" && m.html?.includes("Blue")));
});

test("a reload during a build keeps the original jobs and a late socket close cannot evict the new seat", async (t) => {
  const { duel, submit, messages, advance, builder } = play(t);
  duel.issueSeat("B");
  const ticket = messages.find((m) => m.type === "seat")!;
  const old = duel.seats.get("B")!;
  submit("A", "Blue");
  submit("B", "Red");
  const resumed: ServerMessage[] = [];
  const send = (message: ServerMessage) => resumed.push(message);
  assert.equal(duel.resume(ticket.token, send), "B");
  duel.disconnect("B", old);
  await advance(0);
  const state = resumed.findLast((m) => m.type === "state")!;
  assert.equal(state.offline.length, 0);
  const round = state.room.game!.rounds[0];
  assert.match(round.turns[0].entries.A.html!, /Blue/);
  assert.match(round.turns[0].entries.B.html!, /Red/);
  assert.equal(round.turns.at(-1)?.number, 2);
  assert.equal(builder.doStreamCalls.length, 2);
});

test("returning before expiry cancels the old reservation timer and a later disconnect gets a fresh window", async (t) => {
  const { duel, messages, advance } = play(t);
  duel.issueSeat("B");
  const ticket = messages.find((m) => m.type === "seat")!;
  duel.disconnect("B", duel.seats.get("B")!);
  await advance(40_000);
  const send = () => {};
  assert.equal(duel.resume(ticket.token, send), "B");
  duel.disconnect("B", send);
  await advance(50_000);
  assert.equal(duel.signal.aborted, false);
  await advance(40_000);
  assert.equal(duel.signal.aborted, true);
  assert.equal(duel.resume(ticket.token, send), undefined);
});

test("the server keeps a private submission through explicit leave without saving the viewer's redacted copy", (t) => {
  const { duel, submit, history } = play(t);
  submit("A", "Blue");
  duel.watch(() => {});
  duel.close("B");
  const saved = history().find((row) => row.side === "A");
  assert.equal(saved?.prompt, "Blue");
  assert.equal(saved.revealed, 0);
  assert.notEqual(saved.closed_at, null);
});

test("time pressure resets even a shorter clock and a missed player cannot submit during extra time", async (t) => {
  const { duel, round, submit, use, advance } = play(t);
  const turn = round.turns[0];
  duel.room.players[0].inventory.push("Zeitdruck", "Zeitpolster");
  await advance(55_000);
  use("A", "Zeitdruck");
  use("A", "Zeitpolster");
  assert.equal(deadlineFor(turn, "B") - Date.now(), 20_000);
  await advance(20_000);
  submit("B", "Late");
  assert.equal(turn.entries.B.prompt, undefined);
  assert.equal(turn.revealed, false);
  await advance(44_999);
  submit("A", "Blue");
  assert.equal(turn.revealed, true);
  await advance(1);
  assert.match(turn.entries.A.html!, /Blue/);
  assert.equal(turn.entries.B.agentReply, undefined);
});

test("only the opponent sees live length changes, including replacements and clearing a draft", (t) => {
  const { duel, current, messages, submit, history } = play(t);
  const viewers: ServerMessage[] = [];
  duel.watch((message) => viewers.push(message));
  const deadline = current().deadline;
  const edit = (length: number) => duel.handle("A", { type: "typing", deadline, length });
  edit(4);
  edit(12);
  edit(12);
  edit(3);
  edit(0);
  assert.deepEqual(messages.filter((m) => m.type === "typing").map((m) => m.length), [4, 12, 12, 3, 0]);
  assert.equal(history()[0].prompt, null);
  submit("A", "  Versteckt  ");
  edit(17);
  const updates = messages.filter((m) => m.type === "typing");
  assert.equal(updates.at(-1)?.length, 9);
  assert.doesNotMatch(JSON.stringify(messages), /Versteckt/);
  assert.ok(!viewers.some((message) => message.type === "typing"));
});

test("reconnecting restores the current draft length but cannot carry it into the next turn", async (t) => {
  const { duel, current, messages, submit, advance } = play(t);
  duel.issueSeat("B");
  const ticket = messages.find((m) => m.type === "seat")!;
  const deadline = current().deadline;
  duel.disconnect("B", duel.seats.get("B")!);
  duel.handle("A", { type: "typing", length: 5, deadline });
  const resumed: ServerMessage[] = [];
  duel.resume(ticket.token, (message) => resumed.push(message));
  const update = resumed.find((m) => m.type === "typing");
  assert.equal(update?.length, 5);
  submit("A", "Blue");
  submit("B", "Red");
  await advance(0);
  await advance(wheelMs);
  const next: ServerMessage[] = [];
  duel.resume(ticket.token, (message) => next.push(message));
  duel.handle("A", { type: "typing", length: 8, deadline });
  assert.equal(current().number, 2);
  assert.ok(!next.some((message) => message.type === "typing"));
});

test("the character mine and the personal deadline also limit typing updates", async (t) => {
  const { duel, current, messages, advance, use } = await secondTurn(t, (opensAt) => ({ rule: "Zeichenmine", target: "A", opensAt }));
  await advance(wheelMs);
  const edit = (length: number) => duel.handle("A", { type: "typing", length, deadline: current().deadline });
  duel.room.players[1]!.inventory.push("Zeitdruck");
  use("B", "Zeitdruck");
  edit(-1);
  edit(2.5);
  edit(101);
  edit(100);
  await advance(20_000);
  edit(50);
  assert.deepEqual(messages.filter((m) => m.type === "typing").map((m) => m.length), [100]);
});

test("spy drafts reach only the spy, never spectators or storage, and expire after reveal", async (t) => {
  const { duel, current, messages, use, submit, advance, history } = play(t);
  const viewers: ServerMessage[] = [];
  duel.watch((message) => viewers.push(message));
  duel.room.players[1]!.inventory.push("Spion");
  const type = (text: string) => duel.handle("A", { type: "typing", text, deadline: current().deadline });
  type("Hidden");
  use("B", "Spion");
  type("Draft");
  assert.equal(messages.at(-1)?.type, "spy");
  assert.match(JSON.stringify(messages), /Draft/);
  assert.doesNotMatch(JSON.stringify(history()), /Draft/);
  submit("A", "Blue");
  assert.match(JSON.stringify(messages.at(-1)), /Blue/);
  assert.doesNotMatch(JSON.stringify(viewers), /Blue|Draft/);
  submit("B", "Red");
  await advance(100);
  await advance(wheelMs);
  type("Hidden");
  assert.doesNotMatch(JSON.stringify(messages), /Hidden/);
});

test("stacked sabotage changes a submitted build once and invalid additions cost no item", async (t) => {
  const { duel, round, use, submit, advance, history } = play(t);
  const inventory = duel.room.players[1]!.inventory;
  inventory.push("Sabotage", "Sabotage");
  submit("A", "Red");
  use("B", "Sabotage", "one two three four five six seven eight nine ten eleven");
  use("B", "Sabotage", "Paint it Blue");
  use("B", "Sabotage", "Add controls");
  assert.equal(inventory.length, 0);
  assert.equal(round.turns[0].entries.A.prompt, "Red");
  submit("B", "Red");
  await advance(100);
  assert.match(round.turns[0].entries.A.html!, /Blue/);
  assert.equal(history()[0].prompt, "Red\nPaint it Blue\nAdd controls");
});

async function secondTurn(t: TestContext, spin: (opensAt: number) => Wheel) {
  const match = play(t, undefined, spin);
  await match.advance(60_000);
  return match;
}

test("the wheel locks every turn including the opening turn of a round or rematch", async (t) => {
  const { duel, game, advance, submit, current, history } = startDuel(t);
  const [a, b] = duel.room.players;
  for (const winner of ["A", "B", "A"] as const) {
    for (const number of [1, 2, 3]) {
      const turn = current();
      assert.equal(turn.number, number);
      assert.equal(turn.wheel?.opensAt, Date.now() + wheelMs);
      await advance(wheelMs - 1);
      submit("B", "Too early");
      assert.equal(turn.entries.B.prompt, undefined);
      await advance(1);
      assert.equal(turn.deadline - Date.now(), 60_000);
      if (number === 1) submit(winner, "Blue");
      await advance(60_000);
      assert.equal(turn.reward?.side, number === 1 ? winner : undefined);
    }
    await advance(30_000);
    duel.handle("A", { type: "ready" });
    duel.handle("B", { type: "ready" });
  }
  assert.equal(game.status, "finished");
  assert.equal(current().wheel?.opensAt, Date.now() + wheelMs);
  assert.deepEqual([a.inventory.length, b!.inventory.length], [2, 1]);
  assert.ok(history().every((row) => row.wheel !== null));
});

test("only challenge winners get items and the prize survives a rematch", async (t) => {
  const { duel, game, advance, submit, history } = await secondTurn(t, blitz);
  const [a, b] = duel.room.players;
  assert.deepEqual([a.inventory, b!.inventory], [[], []]);
  await advance(wheelMs);
  submit("A", "Blue");
  assert.equal(a.inventory.length, 0);
  await advance(60_000);
  const prize = game.rounds[0].turns[1].reward;
  assert.ok(prize && prize.side === "A");
  assert.deepEqual(a.inventory, [prize.item]);
  await advance(wheelMs + 60_000);
  await advance(30_000); // Playtest
  await advance(30_000); // Intermission
  await advance(wheelMs);
  submit("A", "Blue");
  await advance(60_000);
  await advance(wheelMs + 60_000);
  await advance(wheelMs + 60_000);
  await advance(30_000);
  assert.equal(game.status, "finished");
  duel.handle("A", { type: "ready" });
  duel.handle("B", { type: "ready" });
  const secondPrize = game.rounds[1].turns[0].reward!;
  assert.deepEqual([a.inventory, b!.inventory], [[prize.item, secondPrize.item], []]);
  const saved = history().find((row) => row.turn_number === 2);
  assert.deepEqual(JSON.parse(String(saved?.reward)), prize);
  assert.equal(JSON.parse(String(saved?.wheel)).rule, "Blitzrunde");
  assert.deepEqual(JSON.parse(String(history().at(-2)!.inventory)), [prize.item, secondPrize.item]);
});

test("sabotage cannot change the short prompt contest and equal lengths earn no prize", async (t) => {
  const { duel, advance, submit, use, current } = await secondTurn(t, (opensAt) => ({ rule: "Kurz & knapp", opensAt }));
  duel.room.players[1]!.inventory.push("Sabotage");
  await advance(wheelMs);
  const first = current();
  submit("A", "Red");
  use("B", "Sabotage", "Make it much longer");
  submit("B", "Blue");
  await advance(100);
  assert.equal(first.reward?.side, "A");
  await advance(wheelMs);
  const second = current();
  submit("A", "Red");
  submit("B", "Blu");
  await advance(100);
  assert.equal(second.reward, undefined);
  assert.equal(duel.room.players[0].inventory.length, 1);
});

test("a time mine ends when turn three draws a character mine for the other side", async (t) => {
  let spins = 0;
  const { duel, advance, submit, current, history } = await secondTurn(t, (opensAt) => ++spins === 2
    ? { rule: "Zeitmine", target: "A", opensAt } : { rule: "Zeichenmine", target: "B", opensAt });
  await advance(wheelMs + 30_000);
  submit("A", "Too late");
  assert.equal(current().entries.A.prompt, undefined);
  submit("B", "Blue");
  await advance(100);
  assert.equal(current().number, 3);
  assert.deepEqual(duel.room.players[1]!.inventory, []);
  await advance(wheelMs + 31_000);
  submit("A", "a".repeat(101));
  submit("B", "b".repeat(101));
  assert.equal(current().entries.A.prompt?.length, 101);
  assert.equal(current().entries.B.prompt, undefined);
  submit("B", "b".repeat(100));
  assert.equal(current().revealed, true);
  assert.equal(duel.room.players[0].inventory.length, 0);
  const rows = history().filter((row) => row.side === "A");
  assert.equal(JSON.parse(String(rows[1].wheel)).rule, "Zeitmine");
  assert.equal(JSON.parse(String(rows[2].wheel)).rule, "Zeichenmine");
});

test("power-up changes only the next build for its owner across a round boundary", async (t) => {
  const { duel, submit, use, advance, powerModel, current, history } = play(t);
  await advance(60_000);
  await advance(wheelMs + 60_000);
  await advance(wheelMs);
  duel.room.players[0].inventory.push("Power-up");
  use("A", "Power-up");
  submit("A", "Red");
  await advance(60_000);
  await advance(30_000);
  assert.equal(powerModel.doStreamCalls.length, 0);
  duel.handle("A", { type: "ready" });
  duel.handle("B", { type: "ready" });
  assert.equal(current().entries.A.poweredUp, true);
  await advance(wheelMs);
  submit("A", "Blue");
  submit("B", "Red");
  await advance(100);
  await advance(wheelMs);
  submit("A", "Red");
  submit("B", "Red");
  await advance(100);
  assert.equal(powerModel.doStreamCalls.length, 1);
  assert.match(JSON.stringify(powerModel.doStreamCalls[0].prompt), /Blue/);
  assert.equal(history().filter((row) => row.powered_up).length, 1);
});

test("invalid builds can only retry with the unused portion of the same output budget", async (t) => {
  const { submit, advance, builder } = play(t);
  submit("A", "Broken");
  submit("B", "Red");
  await advance(100);
  await advance(500);
  assert.deepEqual(builder.doStreamCalls.map((call) => call.maxOutputTokens), [6000, 6000, 5990]);
});

test("the common build deadline ends a retry without delaying the next turn", async (t) => {
  const { submit, advance, builder, round } = play(t);
  const clock = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => clock.signal, { times: 1 });
  submit("A", "Broken");
  submit("B", "Blue");
  await advance(100);
  t.mock.method(builder, "doStream", () => new Promise<never>(() => {}));
  await advance(500);
  assert.equal(round.turns.at(-1)!.number, 1);
  clock.abort();
  await advance(0);
  assert.equal(round.turns.at(-1)!.number, 2);
  assert.match(latestHtml(round, "B")!, /Blue/);
  assert.equal(latestHtml(round, "A"), undefined);
});

test("the intermission expires 30 seconds after the verdict even if only one player is ready", async (t) => {
  const { duel, game, advance, finishRound, messages } = play(t);
  await finishRound("A");
  const start = Date.now() + 30_000;
  await advance(10_000);
  duel.handle("B", { type: "ready" });
  const state = messages.at(-1);
  assert.ok(state?.type === "state" && state.nextRoundAt === start);
  await advance(19_999);
  assert.equal(game.status, "between-rounds");
  await advance(1);
  assert.equal(game.currentRoundNumber, 2);
  assert.equal(game.status, "playing");
  assert.ok(duel.room.players.every((player) => !player?.ready));
  await finishRound("A");
  await advance(30_000);
  assert.equal(duel.room.game, game);
  assert.equal(game.status, "finished");
});

test("both ready skip the break and the original countdown cannot restart the next turn", async (t) => {
  const { duel, game, advance, submit, current, finishRound } = play(t);
  await finishRound("A");
  duel.handle("A", { type: "ready" });
  duel.handle("B", { type: "ready" });
  assert.equal(game.currentRoundNumber, 2);
  await advance(wheelMs);
  submit("A", "Blue");
  await advance(30_000);
  assert.equal(current().entries.A.prompt, "Blue");
  assert.equal(game.currentRoundNumber, 2);
  assert.equal(current().revealed, false);
});

test("the room exhausts its challenge pool across rematches and refills without repeating a task mid-match", async (t) => {
  const { duel, finishRound } = play(t);
  const played = new Set<string>();
  for (let i = 0; i <= tasksById.size; i++) {
    const game = duel.room.game!;
    const task = game.rounds.at(-1)!.taskId;
    if (i < tasksById.size) assert.ok(!played.has(task), "Repeated " + task);
    else assert.ok(played.has(task));
    played.add(task);
    if (game.rounds.length > 1) assert.notEqual(task, game.rounds[0].taskId);
    await finishRound("A");
    duel.handle("A", { type: "ready" });
    duel.handle("B", { type: "ready" });
  }
});

test("the closest word count wins across line breaks and equal distances tie", async (t) => {
  const { advance, current, submit } = await secondTurn(t, (opensAt) => ({ rule: "Punktlandung", opensAt }));
  await advance(wheelMs);
  const first = current();
  submit("A", "rot ".repeat(18));
  submit("B", "blau  \n".repeat(21));
  await advance(100);
  assert.equal(first.reward?.side, "B");
  await advance(wheelMs);
  const second = current();
  submit("A", "rot ".repeat(19));
  submit("B", "blau ".repeat(21));
  await advance(100);
  assert.equal(second.reward, undefined);
});

test("only one qualifying prompt without E wins and a missed submission never counts", async (t) => {
  const { advance, current, submit } = await secondTurn(t, (opensAt) => ({ rule: "Ohne E", opensAt }));
  await advance(wheelMs);
  const first = current();
  submit("A", "Ein Bild");
  await advance(60_000);
  assert.equal(first.reward, undefined);
  await advance(wheelMs);
  const second = current();
  submit("A", "Ein Bild");
  submit("B", "Bild in Blau");
  await advance(100);
  assert.equal(second.reward?.side, "B");
});
