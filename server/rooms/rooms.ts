import type { Room, RoomCode, Side } from "../../shared/game.ts";
import { createGame } from "../rounds/game.ts";

export function createRoom(code: RoomCode, name: string): Room {
  return { code, players: [{ side: "A", name, ready: false }] };
}

export function joinRoom(room: Room, name: string): void {
  if (room.players[1]) throw new Error("Room is full");
  room.players[1] = { side: "B", name, ready: false };
}

export function startGame(room: Room, taskId: string, now = Date.now()): void {
  if (room.game || !room.players[0].ready || !room.players[1]?.ready) {
    throw new Error("Cannot start game");
  }
  room.game = createGame(taskId, now);
}

/** Send this snapshot only to the socket bound to the given seat. */
export function roomForPlayer(room: Room, side: Side) {
  const snapshot = structuredClone(room);
  const turn = snapshot.game?.rounds.at(-1)?.turns.at(-1);
  const opponent = side === "A" ? "B" : "A";
  const entry = turn?.entries[opponent];
  const opponentSubmitted = entry?.prompt !== undefined;
  if (entry && !turn?.revealed) delete entry.prompt;
  return { ...snapshot, opponentSubmitted };
}
