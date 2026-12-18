import assert from "node:assert/strict";
import { on, once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "../../shared/messages.ts";
import { attachGameServer } from "../socket.ts";
import { openStore } from "../storage/store.ts";

test("watching and rejoining a full room preserve both seats and the hidden submission", { timeout: 5000 }, async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const server = createServer();
  attachGameServer(server, {}, openStore(":memory:"));
  const sockets: WebSocket[] = [];
  t.after(() => {
    for (const ws of sockets) ws.terminate();
    server.close();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}/ws`;

  async function connect() {
    const ws = new WebSocket(url);
    sockets.push(ws);
    const messages = on(ws, "message", { signal: t.signal });
    async function next<K extends ServerMessage["type"]>(type: K) {
      while (true) {
        const { value, done } = await messages.next();
        assert.ok(!done);
        const message: ServerMessage = JSON.parse(value[0].toString());
        if (message.type === type) return message as Extract<ServerMessage, { type: K }>;
        assert.notEqual(message.type, "error", JSON.stringify(message));
      }
    }
    await next("hello");
    return { ws, next, send: (command: ClientMessage) => ws.send(JSON.stringify(command)) };
  }

  const a = await connect();
  a.send({ type: "create", name: "Ada" });
  const { code } = await a.next("seat");
  const viewer = await connect();
  viewer.send({ type: "watch", code });
  assert.equal((await viewer.next("state")).side, "viewer");
  const b = await connect();
  b.send({ type: "join", name: "Ben", code });
  const { token } = await b.next("seat");
  await b.next("state");
  a.send({ type: "ready" });
  b.send({ type: "ready" });
  await b.next("state");
  const playing = await b.next("state");
  const { deadline, wheel } = playing.room.game!.rounds[0].turns[0];
  assert.ok(wheel);
  t.mock.timers.tick(wheel.opensAt - Date.now());
  // Even a client that includes draft text must not leak it in the opponent's WebSocket frames.
  const edit = { type: "typing", deadline, length: 6, text: "Geheim" } as const;
  a.send(edit);
  assert.deepEqual(await b.next("typing"), { type: "typing", deadline, length: 6 });
  b.ws.close();
  while (!(await a.next("state")).offline.includes("B")) continue;
  a.send({ type: "prompt", text: "Noch geheim", deadline });
  assert.equal((await a.next("state")).room.submitted.A, true);

  const returning = await connect();
  returning.send({ type: "join", code, name: "Ben" });
  assert.match((await returning.next("error")).message, /voll/);
  returning.send({ type: "resume", code, token });
  const state = await returning.next("state");
  assert.equal(state.side, "B");
  assert.equal(state.room.submitted.A, true);
  assert.doesNotMatch(JSON.stringify(state), /Noch geheim/);
  returning.send({ type: "prompt", text: "Jetzt zeigen", deadline });
  const revealed = await returning.next("state");
  assert.equal(revealed.room.game!.rounds[0].turns[0].entries.A.prompt, "Noch geheim");
});
