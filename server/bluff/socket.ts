import { createOpenAI } from "@ai-sdk/openai";
import { randomBytes } from "node:crypto";
import type { EventEmitter } from "node:events";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import type { BluffClientMessage, BluffServerMessage } from "../../shared/bluff.ts";
import { createBluffRoom, type BluffRoom, type Send } from "./room.ts";

export const bluffPath = "/ws/bluff";

/** "Echt KI?" rooms on their own socket path, separate from the duel server. */
export function attachBluffServer(server: EventEmitter, env: Record<string, string | undefined> = process.env) {
  const openai = env.OPENAI_API_KEY ? createOpenAI({ apiKey: env.OPENAI_API_KEY }) : undefined;
  const model = openai?.(env.OPENAI_BLUFF_MODEL || env.OPENAI_MODEL || "gpt-6-luna");
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const rooms = new Map<string, BluffRoom>();
  const lobby = new Set<Send>();

  function roomList(): BluffServerMessage {
    return {
      type: "rooms",
      rooms: [...rooms.values()].filter((room) => room.phase === "lobby")
        .map((room) => ({ code: room.code, host: room.host, players: room.size })),
    };
  }
  const updateLobby = () => {
    const message = roomList();
    for (const send of lobby) send(message);
  };

  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    if (req.url !== bluffPath) return;
    const origin = req.headers.origin;
    if (origin && origin !== "http://" + req.headers.host && origin !== "https://" + req.headers.host) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit("connection", ws, req));
  }
  server.on("upgrade", upgrade);

  sockets.on("connection", (ws) => {
    let session: { room: BluffRoom; player: string } | undefined;
    const send: Send = (message) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify(message));
      if (message.type === "closed") {
        session = undefined;
        lobby.add(send);
        send(roomList());
      }
    };
    const error = (message: string) => send({ type: "error", message });
    send({ type: "hello", live: !!model });
    lobby.add(send);
    send(roomList());

    function enter(room: BluffRoom, player: string | undefined) {
      if (!player) return;
      lobby.delete(send);
      session = { room, player };
    }

    ws.on("message", (raw) => {
      let command: BluffClientMessage;
      try {
        command = JSON.parse(raw.toString());
      } catch {
        return error("Ungültige Nachricht.");
      }
      if (!command || typeof command.type !== "string") return error("Ungültige Aktion.");
      if (session) {
        if (command.type === "leave") return session.room.leave(session.player);
        const problem = session.room.handle(session.player, command);
        if (problem) error(problem);
        return;
      }
      if (command.type === "resume") {
        const room = rooms.get(command.code);
        const player = typeof command.token === "string" ? room?.resume(command.token, send) : undefined;
        if (!room || !player) return send({ type: "closed", message: "Der Platz ist nicht mehr verfügbar." });
        return enter(room, player);
      }
      if (command.type !== "create" && command.type !== "join") return error("Bitte zuerst einem Raum beitreten.");
      const name = typeof command.name === "string" && command.name.trim();
      if (!name || name.length > 30) return error("Bitte einen Namen mit bis zu 30 Zeichen eingeben.");
      let room: BluffRoom | undefined;
      if (command.type === "create") {
        let code: string;
        do code = randomBytes(3).toString("hex").toUpperCase(); while (rooms.has(code));
        room = createBluffRoom(code, {
          model,
          onChange: updateLobby,
          onClose: () => { rooms.delete(code); updateLobby(); },
        });
        rooms.set(code, room);
      } else {
        room = rooms.get(String(command.code).trim().toUpperCase());
        if (!room) return error("Raum nicht gefunden. Bitte den Code prüfen.");
      }
      const joined = room.join(name, send);
      if (!joined.player) return error(joined.error ?? "Beitritt fehlgeschlagen.");
      enter(room, joined.player);
    });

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
      session?.room.disconnect(session.player, send);
    });
  });

  server.once("close", () => {
    server.off("upgrade", upgrade);
    for (const ws of sockets.clients) ws.terminate();
    for (const room of rooms.values()) room.close();
    sockets.close();
  });
}
