import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { Command, ServerMessage } from "../../shared/messages.ts";
import type { RoyaleState } from "../../shared/royale.ts";
import { createRoyale } from "./royale.ts";

const finish = {
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 10, text: 10, reasoning: 0 },
  },
} as const;

function setup(t: TestContext, size: number) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const body = "<p>" + JSON.stringify(prompt.at(-1)).match(/page\d+/)?.[0] + "</p>";
      const result = prompt.some((m) => m.role === "assistant")
        ? { reply: "OK", edits: [{ section: "body", find: "", replace: body }] }
        : { reply: "OK", body, css: "", javascript: "" };
      return { stream: simulateReadableStream({
        initialDelayInMs: null, chunkDelayInMs: null,
        chunks: [
          { type: "stream-start", warnings: [] }, { type: "text-start", id: "1" },
          { type: "text-delta", id: "1", delta: JSON.stringify(result) }, { type: "text-end", id: "1" },
          { type: "finish", ...finish },
        ],
      }) };
    },
    doGenerate: async ({ prompt }) => {
      const constraint = JSON.stringify(prompt.at(-1)).includes("Extra eins") ? "Extra zwei bitte." : "Extra eins bitte.";
      return { content: [{ type: "text", text: JSON.stringify({ constraint, alreadyInAny: false }) }], warnings: [], ...finish };
    },
  });
  const game = createRoyale("PARTY", { model, turnMs: 60_000, updateLobby() {} });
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
  return { game, players, host, viewer, model, client, advance, playTurn, openBallot };
}

test("ten private three-turn builds receive two shared requests before an anonymous two-vote ballot", async (t) => {
  const { players, host, viewer, model, advance, playTurn, openBallot } = setup(t, 10);
  host.submit("secret page0");
  assert.doesNotMatch(JSON.stringify(players[1].state), /secret/);
  players.slice(1).forEach((p, i) => p.submit("secret page" + (i + 1)));
  await advance();
  assert.equal(host.state.turn, 2);
  assert.match(host.state.preview!, /page0/);
  assert.doesNotMatch(JSON.stringify(viewer.state), /page0|secret/);
  assert.doesNotMatch(JSON.stringify(players[1].state), /page0/);
  const firstRequest = JSON.stringify(model.doGenerateCalls[0].prompt);
  for (let i = 0; i < 10; i++) assert.ok(firstRequest.includes("<p>page" + i + "</p>"));
  assert.doesNotMatch(firstRequest, /secret|Player 0/);
  await playTurn();
  assert.deepEqual(host.state.constraints, ["Extra eins bitte.", "Extra zwei bitte."]);
  assert.deepEqual(players[9].state.constraints, host.state.constraints);
  await playTurn();
  assert.doesNotMatch(JSON.stringify(model.doStreamCalls), /Extra eins|Extra zwei/);
  await openBallot();
  const own = host.state.ownBuild!;
  const other = (own + 1) % 10;
  host.vote(own, other);
  host.vote(other, other);
  host.vote(other);
  assert.equal(host.errors.length, 3);
  assert.equal(host.state.voted, false);
  assert.match(host.state.builds[own].html, /(<p>page0<\/p>){3}/);
  assert.equal(viewer.state.ownBuild, undefined);
  for (const p of players) {
    const mine = p.state.ownBuild!;
    p.vote((mine + 1) % 10, (mine + 2) % 10);
  }
  assert.equal(viewer.state.phase, "runoff");
  assert.equal(viewer.state.results, undefined);
  for (const p of players) p.vote(p === host ? other : own);
  assert.equal(host.state.winner, own);
  assert.equal(viewer.state.results![own].runoff, 9);
  assert.equal(viewer.state.results![own].author, "Player 0");
  assert.deepEqual(viewer.state.winningPrompts, Array(3).fill("secret page0"));
});

test("a missed turn keeps the previous build and a second win ends the match without a third round", async (t) => {
  const { host, players, advance, playTurn, openBallot } = setup(t, 3);
  const first = host.state.task!.id;
  for (let round = 1; round <= 2; round++) {
    await playTurn();
    const before = host.state.preview;
    await advance(host.state.deadline! - Date.now());
    assert.equal(host.state.turn, 3);
    assert.equal(host.state.preview, before);
    await playTurn();
    await openBallot();
    const own = host.state.ownBuild!;
    host.vote((own + 1) % 3);
    players[1].vote(own);
    players[2].vote(own);
    assert.equal(host.state.players[0].wins, round);
    if (round === 1) {
      await advance(30_000);
      assert.notEqual(host.state.task!.id, first);
      assert.equal(host.state.preview, undefined);
      assert.deepEqual(host.state.constraints, []);
    }
  }
  await advance(30_000);
  assert.equal(host.state.phase, "finished");
});

test("leaving during generation stops drafts from reopening the old room while the other three continue", async (t) => {
  const { host, players, advance } = setup(t, 4);
  const leaving = players[3];
  players.forEach((p, i) => p.submit("page" + i));
  leaving.act({ type: "leave" });
  const last = leaving.state;
  await advance();
  assert.equal(leaving.state, last);
  assert.equal(host.state.turn, 2);
  assert.equal(host.state.players.length, 3);
});

test("reconnecting during the presentation resumes the same build and timeouts settle a repeated tie", async (t) => {
  const { game, host, client, advance, playTurn } = setup(t, 3);
  await playTurn();
  await playTurn();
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
  assert.equal(back.state.phase, "runoff");
  await advance(10_000);
  assert.ok(back.state.byLot);
  assert.equal(back.state.players.reduce((sum, p) => sum + p.wins, 0), 1);
});
