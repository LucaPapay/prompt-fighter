import { createOpenAI } from "@ai-sdk/openai";
import { createHash, randomBytes } from "node:crypto";
import type { EventEmitter } from "node:events";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import type { ClientMessage, ServerMessage, Snapshot } from "../shared/messages.ts";
import { captureBuilds } from "./jury/screenshots.ts";
import { createRoyale } from "./rooms/royale.ts";
import { createDuel, type Send } from "./rooms/duel.ts";
import { createRoom, joinRoom } from "./rooms/rooms.ts";
import { openStore } from "./storage/store.ts";

function historyHash(key: unknown) {
  if (typeof key === "string" && /^[0-9a-f]{64}$/.test(key)) return createHash("sha256").update(key).digest("hex");
}

export function attachGameServer(server: EventEmitter, env: Record<string, string | undefined> = process.env, store = openStore()) {
  const openai = env.OPENAI_API_KEY ? createOpenAI({ apiKey: env.OPENAI_API_KEY }) : undefined;
  const model = openai?.(env.OPENAI_MODEL || "gpt-6-luna");
  const powerModel = openai?.(env.OPENAI_POWER_MODEL || "gpt-6.1-terra");
  const judgeModel = openai?.(env.OPENAI_JUDGE_MODEL || "gpt-6.3-astra");
  const seconds = Number(env.TURN_SECONDS ?? 60);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 600) throw new Error("Invalid TURN_SECONDS");

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16_384 });
  const games = new Map<string, ReturnType<typeof createDuel>>();
  const royales = new Map<string, ReturnType<typeof createRoyale>>();
  const lobby = new Set<Send>();

  function roomList(): ServerMessage {
    const rooms = Array.from(games.values(), ({ room }) => ({
      code: room.code, host: room.players[0].name, guest: room.players[1]?.name,
    }));
    return { type: "rooms", rooms: [...rooms, ...Array.from(royales.values(), (game) => game.listing())] };
  }

  function updateLobby() {
    const message = roomList();
    for (const send of lobby) send(message);
  }

  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    if (req.url !== "/ws") return;
    const origin = req.headers.origin;
    if (origin && origin !== "http://" + req.headers.host && origin !== "https://" + req.headers.host) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit("connection", ws, req));
  }
  server.on("upgrade", upgrade);

  sockets.on("connection", (ws) => {
    let royale: ReturnType<typeof createRoyale> | undefined;
    let session: { game: ReturnType<typeof createDuel>; side: Snapshot["side"] } | undefined;
    const send: Send = (message) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify(message));
      if (message.type === "closed") {
        session = undefined;
        royale = undefined;
        lobby.add(send);
        send(roomList());
      }
    };
    const error = (message: string) => send({ type: "error", message });
    send({ type: "hello", live: !!model, turnSeconds: seconds });

    lobby.add(send);
    send(roomList());

    ws.on("message", (raw) => {
      let command: ClientMessage;
      try {
        command = JSON.parse(raw.toString());
      } catch {
        return error("Ungültige Nachricht.");
      }
      if (!command || typeof command.type !== "string") return error("Ungültige Aktion.");
      if (command.type === "history") {
        const hash = historyHash(command.historyKey);
        const unavailable = () => send({ type: "history-error", message: "Spielverlauf nicht verfügbar." });
        if (!hash) return unavailable();
        try {
          if (command.gameId === undefined) return send({ type: "history", games: store.finishedGames(hash) });
          if (!Number.isSafeInteger(command.gameId)) return unavailable();
          const turns = store.replay(hash, command.gameId);
          if (!turns.length) return unavailable();
          return send({ type: "replay", gameId: command.gameId, turns });
        } catch {
          return unavailable();
        }
      }
      if (royale) return royale.handle(send, command);
      if (session) {
        if (session.side !== "viewer") {
          if (session.game.seats.get(session.side) === send) session.game.handle(session.side, command);
          return;
        }
        if (command.type !== "leave") return error("Im Zuschauermodus sind keine Spielzüge möglich.");
        session.game.unwatch(send);
        return send({ type: "closed", message: "" });
      }
      if ("code" in command) {
        const game = royales.get(command.code);
        if (game && (command.type === "watch" || command.type === "resume")) {
          if (command.type === "watch") game.watch(send);
          else if (!game.resume(command.token, send)) return send({ type: "closed", message: "Der reservierte Platz ist abgelaufen." });
          lobby.delete(send);
          royale = game;
          return;
        }
      }
      if (command.type === "resume") {
        const game = games.get(command.code);
        const side = game?.resume(command.token, send);
        if (!game || !side) return send({ type: "closed", message: "Der reservierte Platz ist abgelaufen." });
        lobby.delete(send);
        session = { game, side };
        return;
      }
      if (command.type === "watch") {
        const game = games.get(command.code);
        if (!game) return send({ type: "closed", message: "Dieser Raum ist nicht mehr verfügbar." });
        lobby.delete(send);
        session = { game, side: "viewer" };
        return game.watch(send);
      }
      if (command.type !== "create" && command.type !== "join") return error("Bitte zuerst einem Raum beitreten.");
      const name = typeof command.name === "string" && command.name.trim();
      if (!name || name.length > 30) return error("Bitte einen Namen mit bis zu 30 Zeichen eingeben.");

      if (command.type === "create") {
        let code: string;
        do code = randomBytes(3).toString("hex").toUpperCase(); while (games.has(code) || royales.has(code));
        if (command.mode === "royale") {
          royale = createRoyale(code, { model, turnMs: seconds * 1000, updateLobby });
          royales.set(code, royale);
          royale.signal.addEventListener("abort", () => {
            royales.delete(code);
            updateLobby();
          });
          lobby.delete(send);
          royale.join(name, send);
          return;
        }
        const room = createRoom(code, name);
        let storage;
        try {
          storage = store.startRoom(room);
        } catch (cause) {
          console.error("Could not save room", cause instanceof Error ? cause.name : "Unknown error");
          return error("Der Raum konnte nicht gespeichert werden. Bitte erneut versuchen.");
        }
        const game = createDuel(room, send, { model, judgeModel, capture: captureBuilds, powerModel, turnMs: seconds * 1000, storage });
        games.set(code, game);
        game.signal.addEventListener("abort", () => {
          games.delete(code);
          updateLobby();
        });
        session = { game, side: "A" };
        game.issueSeat("A", historyHash(command.historyKey));
      } else {
        const game = games.get(command.code);
        const party = royales.get(command.code);
        if (party) {
          if (party.join(name, send)) {
            royale = party;
            lobby.delete(send);
          }
          return;
        }
        if (!game) return error("Raum nicht gefunden. Bitte den Code prüfen.");
        if (game.seats.has("B")) return error("Dieser Raum ist bereits voll.");
        joinRoom(game.room, name);
        game.seats.set("B", send);
        session = { game, side: "B" };
        game.issueSeat("B", historyHash(command.historyKey));
      }
      lobby.delete(send);
      session.game.broadcast();
      updateLobby();
    });
    // A lost network can leave a half-open socket with no close event.
    let alive = true;
    ws.on("pong", () => { alive = true; });
    const heartbeat = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 15_000);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearInterval(heartbeat);
      lobby.delete(send);
      royale?.disconnect(send);
      if (session?.side === "viewer") session.game.unwatch(send);
      else if (session) session.game.disconnect(session.side, send);
    });
  });

  server.once("close", () => {
    server.off("upgrade", upgrade);
    for (const ws of sockets.clients) ws.terminate();
    for (const game of games.values()) game.close();
    for (const game of royales.values()) game.close();
    sockets.close();
    store.close();
  });
}
