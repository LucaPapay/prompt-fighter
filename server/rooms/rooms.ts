import type { Room, RoomCode } from "../../shared/game.ts";
import type { Snapshot } from "../../shared/messages.ts";
import { createGame, latestHtml } from "../rounds/game.ts";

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

/** Only a player's own socket may see their prompt before reveal. */
export function roomForPlayer(room: Room, side: Snapshot["side"]) {
  const snapshot = structuredClone(room);
  const round = snapshot.game?.rounds.at(-1);
  const turn = round?.turns.at(-1);
  // Clients use the presence of HTML to distinguish settled builds from drafts.
  if (round && turn?.revealed) {
    for (const entry of Object.values(turn.entries)) {
      if (entry.agentReply && entry.html === undefined) {
        entry.html = latestHtml(round, entry.side) ?? "<!doctype html><body></body>";
      }
    }
  }
  const submitted = {
    A: turn?.entries.A.prompt !== undefined,
    B: turn?.entries.B.prompt !== undefined,
  };
  if (turn && !turn.revealed) {
    for (const entry of Object.values(turn.entries)) {
      if (entry.side !== side) delete entry.prompt;
    }
  }
  const opponentSubmitted = side !== "viewer" && submitted[side === "A" ? "B" : "A"];
  return { ...snapshot, submitted, opponentSubmitted };
}
