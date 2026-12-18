import { createOpenAI } from "@ai-sdk/openai";
import { randomBytes } from "node:crypto";
import type { EventEmitter } from "node:events";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import type { Side } from "../shared/game.ts";
import type { Command } from "../shared/messages.ts";
import { createDuel, type Send } from "./rooms/duel.ts";
import { createRoom, joinRoom } from "./rooms/rooms.ts";

export function attachGameServer(server: EventEmitter, env: Record<string, string | undefined> = process.env) {
  const openai = env.OPENAI_API_KEY ? createOpenAI({ apiKey: env.OPENAI_API_KEY }) : undefined;
  const model = openai?.(env.OPENAI_MODEL || "gpt-4.1-mini");
  const judgeModel = env.OPENAI_JUDGE_MODEL ? openai?.(env.OPENAI_JUDGE_MODEL) : model;
  const seconds = Number(env.TURN_SECONDS ?? 60);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 600) throw new Error("Invalid TURN_SECONDS");

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16_384 });
  const games = new Map<string, ReturnType<typeof createDuel>>();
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
    let seat: { game: ReturnType<typeof createDuel>; side: Side } | undefined;
    const send: Send = (message) => {
      if (message.type === "closed") seat = undefined;
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    };
    const error = (message: string) => send({ type: "error", message });
    send({ type: "hello", live: !!model, turnSeconds: seconds });

    ws.on("message", (raw) => {
      let command: Command;
      try {
        command = JSON.parse(raw.toString());
      } catch {
        return error("Ungültige Nachricht.");
      }
      if (!command || typeof command.type !== "string") return error("Ungültige Aktion.");
      if (seat) return seat.game.handle(seat.side, command);
      if (command.type !== "create" && command.type !== "join") return error("Bitte zuerst einem Raum beitreten.");
      const name = typeof command.name === "string" && command.name.trim();
      if (!name || name.length > 30) return error("Bitte einen Namen mit bis zu 30 Zeichen eingeben.");

      if (command.type === "create") {
        let code: string;
        do code = randomBytes(3).toString("hex").toUpperCase(); while (games.has(code));
        const game = createDuel(createRoom(code, name), send, model, seconds * 1000, judgeModel);
        games.set(code, game);
        game.signal.addEventListener("abort", () => games.delete(code));
        seat = { game, side: "A" };
      } else {
        const game = games.get(command.code);
        if (!game) return error("Raum nicht gefunden. Bitte den Code prüfen.");
        if (game.seats.has("B")) return error("Dieser Raum ist bereits voll.");
        joinRoom(game.room, name);
        game.seats.set("B", send);
        seat = { game, side: "B" };
      }
      seat.game.broadcast();
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => seat?.game.close(seat.side));
  });

  server.once("close", () => {
    server.off("upgrade", upgrade);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  });
}
