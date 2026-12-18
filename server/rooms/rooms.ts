import type { Room, RoomCode } from "../../shared/game.ts";
import type { Snapshot } from "../../shared/messages.ts";
import { affected } from "../../shared/items.ts";
import { createGame, latestHtml } from "../rounds/game.ts";

export function createRoom(code: RoomCode, name: string): Room {
  return { code, players: [{ side: "A", name, ready: false, inventory: [] }] };
}

export function joinRoom(room: Room, name: string): void {
  if (room.players[1]) throw new Error("Room is full");
  room.players[1] = { side: "B", name, ready: false, inventory: [] };
}

export function startGame(room: Room, taskId: string, now = Date.now()): void {
  if (room.game || !room.players[0].ready || !room.players[1]?.ready) {
    throw new Error("Cannot start game");
  }
  room.game = createGame(taskId, now);
}

/** Hide inventories, sabotage text and unspied prompts from other seats and viewers. */
export function roomForPlayer(room: Room, side: Snapshot["side"]) {
  const snapshot = structuredClone(room);
  for (const player of snapshot.players) {
    if (player && player.side !== side) player.inventory = [];
  }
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
      if (entry.side !== side && (side === "viewer" || !affected(turn, entry.side, "Spion"))) delete entry.prompt;
    }
    for (const use of turn.uses) {
      if (use.by !== side) delete use.text;
    }
  }
  const opponentSubmitted = side !== "viewer" && submitted[side === "A" ? "B" : "A"];
  return { ...snapshot, submitted, opponentSubmitted };
}
