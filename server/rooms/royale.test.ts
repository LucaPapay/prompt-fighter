import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { Command, ServerMessage } from "../../shared/messages.ts";
import type { RoyaleRule, RoyaleState } from "../../shared/royale.ts";
import { challengePoints } from "../rounds/royale.ts";
import { createRoyale } from "./royale.ts";

const finish = {
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 10, text: 10, reasoning: 0 },
  },
} as const;

function setup(t: TestContext, size: number, rules?: RoyaleRule[]) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const body = "<p>" + JSON.stringify(prompt.at(-1)).match(/page\d+/)?.[0] + "</p>";
      const result = { reply: "OK", body, css: "", javascript: "" };
      return { stream: simulateReadableStream({
        initialDelayInMs: null, chunkDelayInMs: null,
        chunks: [
          { type: "stream-start", warnings: [] }, { type: "text-start", id: "1" },
          { type: "text-delta", id: "1", delta: JSON.stringify(result) }, { type: "text-end", id: "1" },
          { type: "finish", ...finish },
        ],
      }) };
    },
  });
  const game = createRoyale("PARTY", {
    model, turnMs: 60_000, updateLobby() {},
    draw: rules && (() => rules.shift()!),
  });
  t.after(() => game.close());
  function client() {
    let state: RoyaleState;
    let token = "";
    const errors: string[] = [];
    function send(message: ServerMessage) {
      if (message.type === "royale") state = message;
      if (message.type === "seat") token = message.token;
      if (message.type === "error") errors.push(message.message);
    }
    return {
      send, errors, get state() { return state; }, get token() { return token; },
      act: (command: Command) => game.handle(send, command),
      submit: (text: string) => game.handle(send, { type: "prompt", text, deadline: state.deadline! }),
      vote: (...choices: number[]) => game.handle(send, { type: "vote", choices, deadline: state.deadline! }),
    };
  }
  const players = Array.from({ length: size }, (_, i) => {
    const p = client();
    assert.ok(game.join("Player " + i, p.send));
    if (i) p.act({ type: "ready" });
    return p;
  });
  const viewer = client();
  game.watch(viewer.send);
  const host = players[0];
  host.act({ type: "start" });
  async function advance(ms = 0) {
    t.mock.timers.tick(ms);
    await setImmediate();
  }
  async function playTurn() {
    players.forEach((p, i) => p.submit("secret page" + i));
    await advance();
  }
  async function openBallot() {
    for (let i = 0; i < size; i++) {
      const { phase, showing, builds, deadline } = host.state;
      assert.equal(phase, "showcase");
      assert.equal(showing, i);
      assert.equal(builds.length, 1);
      assert.deepEqual(viewer.state.builds, builds);
      players.forEach((p) => p.act({ type: "skip", deadline: deadline! }));
    }
    assert.equal(host.state.phase, "vote");
  }
  function openPrompts() {
    t.mock.timers.tick(host.state.wheel!.opensAt - Date.now());
  }
  openPrompts();
  return { game, players, host, viewer, client, advance, playTurn, openBallot, openPrompts };
}

test("one submission per player leads directly to the anonymous showcase and three-vote ballot", async (t) => {
  const { players, host, viewer, advance, openBallot } = setup(t, 10);
  host.submit("secret page0");
  assert.doesNotMatch(JSON.stringify(players[1].state), /secret/);
  players.slice(1).forEach((p, i) => p.submit("secret page" + (i + 1)));
  assert.doesNotMatch(JSON.stringify(viewer.state), /page0|secret/);
  await advance();
  assert.equal(host.state.phase, "showcase");
  assert.doesNotMatch(JSON.stringify(viewer.state), /secret/);
  await openBallot();
  const own = host.state.ownBuild!;
  const other = (own + 1) % 10;
  const third = (own + 2) % 10;
  host.vote(own, other, third);
  host.vote(other, other, third);
  host.vote(other, third);
  assert.equal(host.errors.length, 3);
  assert.equal(host.state.voted, false);
  assert.match(host.state.builds[own].html, /<p>page0<\/p>/);
  assert.equal(viewer.state.ownBuild, undefined);
  for (const p of players) {
    const mine = p.state.ownBuild!;
    p.vote((mine + 1) % 10, (mine + 2) % 10, (mine + 3) % 10);
  }
  assert.equal(viewer.state.phase, "results");
  assert.ok(viewer.state.results!.every((row) => row.votes === 3));
});

test("five rounds add votes and challenge points even when someone leads by three wins", async (t) => {
  const { host, players, advance, playTurn, openBallot, openPrompts } = setup(t, 3,
    ["Blitzrunde", "Schlusslicht", "Einzigartig", "Verbotener Buchstabe", "Gleichgesinnt"]);
  const tasks = new Set<string>();
  for (const expected of [4, 6, 7, 8, 11]) {
    assert.ok(!tasks.has(host.state.task!.id));
    tasks.add(host.state.task!.id);
    await playTurn();
    await openBallot();
    const own = host.state.ownBuild!;
    host.vote((own + 1) % 3);
    players[1].vote(own);
    players[2].vote(own);
    assert.equal(host.state.players[0].points, expected);
    if (expected !== 11) {
      assert.equal(host.state.phase, "results");
      await advance(30_000);
      host.submit("too early");
      assert.equal(host.state.players[0].submitted, false);
      openPrompts();
    }
  }
  assert.equal(host.state.phase, "finished");
  assert.equal(host.state.champion, host.state.me);
});

test("only a tied final score opens a single-vote runoff and its votes do not inflate totals", async (t) => {
  const { host, players, viewer, advance, openBallot, openPrompts } = setup(t, 4,
    ["Blitzrunde", "Schlusslicht", "Einzigartig", "Verbotener Buchstabe", "Gleichgesinnt"]);
  for (let round = 1; round <= 5; round++) {
    // The first player earns +2 in round one, then loses 2 for submitting last.
    const sequence = round === 2 ? [1, 2, 3, 0] : [0, 1, 2, 3];
    for (const i of sequence) players[i].submit("secret page" + i);
    await advance();
    await openBallot();
    for (const p of players) {
      const mine = p.state.ownBuild!;
      p.vote((mine + 1) % 4, (mine + 2) % 4);
    }
    if (round < 5) {
      for (const p of players) p.act({ type: "ready" });
      openPrompts();
    }
  }
  assert.equal(host.state.phase, "runoff");
  assert.equal(viewer.state.results, undefined);
  const own = host.state.ownBuild!;
  for (const p of players) p.vote(p === host ? (own + 1) % 4 : own);
  assert.equal(host.state.champion, host.state.me);
  assert.equal(host.state.results!.find((row) => row.id === host.state.me)?.runoff, 3);
  assert.ok(host.state.players.every((p) => p.points === 9));
});

test("leaving during generation stops drafts from reopening the old room while the other three continue", async (t) => {
  const { host, players, advance } = setup(t, 4);
  const leaving = players[3];
  players.forEach((p, i) => p.submit("page" + i));
  leaving.act({ type: "leave" });
  const last = leaving.state;
  await advance();
  assert.equal(leaving.state, last);
  assert.equal(host.state.phase, "showcase");
  assert.equal(host.state.players.length, 3);
});

test("a reconnect resumes the current build and missing votes never create a random round winner", async (t) => {
  const { game, host, client, advance, playTurn } = setup(t, 3, ["Blitzrunde"]);
  await playTurn();
  game.disconnect(host.send);
  await advance(15_000);
  const back = client();
  assert.ok(game.resume(host.token, back.send));
  assert.equal(back.state.showing, 1);
  assert.equal(back.state.me, host.state.me);
  await advance(15_000);
  await advance(15_000);
  assert.equal(back.state.phase, "vote");
  await advance(20_000);
  assert.equal(back.state.phase, "results");
  assert.equal(back.state.players[0].points, 2);
  assert.ok(back.state.results!.every((r) => !r.votes));
});

test("a missed deadline leaves only the submitted builds in the showcase", async (t) => {
  const { host, players, advance } = setup(t, 3);
  host.submit("page0");
  host.submit("page2");
  players[1].submit("page1");
  await advance(60_000);
  assert.equal(host.state.phase, "showcase");
  assert.equal(host.state.buildCount, 2);
  await advance(15_000);
  await advance(15_000);
  assert.equal(host.state.phase, "vote");
  assert.match(host.state.builds[host.state.ownBuild!].html, /page0/);
});

test("repeated words within a single prompt never trigger a penalty and multiple overlaps cost one point", () => {
  const scores = challengePoints("Einzigartig", [
    { id: 1, prompt: "Farbe! HÖHE, Farbe." },
    { id: 2, prompt: "höhe farbe" },
    { id: 3, prompt: "Licht licht" },
  ]);
  assert.equal(scores.get(1)?.bonus, -1);
  assert.equal(scores.get(2)?.bonus, -1);
  assert.ok(!scores.has(3));
});

test("popularity counts distinct authors, allowing tied words but only one bonus per person", () => {
  const scores = challengePoints("Gleichgesinnt", [
    { id: 1, prompt: "blau rot" }, { id: 2, prompt: "Blau" }, { id: 3, prompt: "rot" },
    { id: 4, prompt: "gelb gelb gelb" },
  ]);
  for (const id of [1, 2, 3]) assert.equal(scores.get(id)?.bonus, 1);
  assert.ok(!scores.has(4));
});

test("equal distances to 20 words favor the earlier submission while shortest counts characters", () => {
  const prompts = [
    { id: 5, prompt: "Alpen ".repeat(21).trim() },
    { id: 2, prompt: "Rad ".repeat(19).trim() },
  ];
  assert.equal(challengePoints("Kurz & knapp", prompts).get(2)?.bonus, 2);
  assert.equal(challengePoints("Punktlandung", prompts).get(5)?.bonus, 2);
});
