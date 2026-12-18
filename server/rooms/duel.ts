import { randomInt } from "node:crypto";
import type { Room, Side, Turn } from "../../shared/game.ts";
import type { Command, Draft, ServerMessage, Snapshot } from "../../shared/messages.ts";
import type { LanguageModel } from "ai";
import { build } from "../agents/openai.ts";
import { judge } from "../jury/judge.ts";
import { bothSubmitted, latestHtml, recordBuild, recordVerdict, revealPrompts, startNextRound, startNextTurn, submitPrompt } from "../rounds/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import type { RoomStore } from "../storage/store.ts";
import { roomForPlayer, startGame } from "./rooms.ts";

export type Send = (message: ServerMessage) => void;

type DuelOptions = {
  model?: LanguageModel;
  judgeModel?: LanguageModel;
  turnMs: number;
  storage: RoomStore;
};

export function createDuel(room: Room, host: Send, { model, judgeModel = model, turnMs, storage }: DuelOptions) {
  const seats = new Map<Side, Send>([["A", host]]);
  const viewers = new Set<Send>();
  const drafts = new Map<Side, Draft>();
  const controller = new AbortController();
  const { signal } = controller;
  let timer: NodeJS.Timeout;

  function snapshot(side: Snapshot["side"]): Snapshot {
    const current = room.game?.rounds.at(-1);
    return { type: "state", side, room: roomForPlayer(room, side), now: Date.now(), turnMs,
      task: current && tasksById.get(current.taskId) };
  }

  function watch(send: Send) {
    viewers.add(send);
    send(snapshot("viewer"));
    for (const draft of drafts.values()) send(draft);
  }

  function broadcast() {
    // Save the authoritative state before redacting prompts for each recipient.
    try {
      storage.save(room);
    } catch (error) {
      console.error("Could not save duel", error instanceof Error ? error.name : "Unknown error");
      return close(undefined, "Der Spielstand konnte nicht gespeichert werden. Der Raum wurde geschlossen.");
    }
    for (const [side, send] of seats) send(snapshot(side));
    if (viewers.size) {
      const state = snapshot("viewer");
      for (const send of viewers) send(state);
    }
  }

  function notifyAll(message: Draft | { type: "error"; message: string }) {
    for (const send of seats.values()) send(message);
    for (const send of viewers) send(message);
  }

  function close(leaver?: Side, failure = "Fehler beim Erstellen oder Bewerten. Bitte ein neues Spiel starten.") {
    if (signal.aborted) return;
    clearTimeout(timer);
    controller.abort();
    try {
      storage.close();
    } catch (error) {
      console.error("Could not mark room closed", error instanceof Error ? error.name : "Unknown error");
    }
    for (const [side, send] of seats) {
      const message = !leaver ? failure
        : side === leaver ? "" : "Die Gegenseite hat den Raum verlassen.";
      send({ type: "closed", message });
    }
    for (const send of viewers) send({ type: "closed", message: "Das Duell wurde beendet." });
    viewers.clear();
    seats.clear();
  }

  function scheduleTurn() {
    const turn = room.game!.rounds.at(-1)!.turns.at(-1)!;
    turn.deadline = Date.now() + turnMs;
    timer = setTimeout(() => finishIfDue(turn), turnMs);
  }

  function finishIfDue(turn: Turn) {
    if (signal.aborted || turn.revealed || turn !== room.game?.rounds.at(-1)?.turns.at(-1)) return;
    clearTimeout(timer);
    const now = Date.now();
    const jobs = revealPrompts(turn, now);
    if (!turn.revealed) {
      timer = setTimeout(() => finishIfDue(turn), turn.deadline - now);
      return;
    }
    broadcast();
    if (signal.aborted) return;
    finishTurn(turn, jobs).catch((error) => {
      if (signal.aborted) return;
      console.error("Duel failed", error instanceof Error ? error.name : "Unknown error");
      close();
    });
  }

  async function finishTurn(turn: Turn, jobs: ReturnType<typeof revealPrompts>) {
    const game = room.game!;
    const round = game.rounds.at(-1)!;
    const task = tasksById.get(round.taskId)!;
    await Promise.all(jobs.map(async ({ side }) => {
      function update(reply: string, html?: string) {
        const draft: Draft = { type: "draft", side, deadline: turn.deadline, reply, html };
        drafts.set(side, draft);
        notifyAll(draft);
      }

      let result;
      try {
        result = await build(model, task, round, side, signal, update);
      } catch (error) {
        if (signal.aborted) return;
        console.warn("Build failed", side, error instanceof Error ? error.name : "Unknown error");
        const reply = latestHtml(round, side)
          ? "Die Erstellung ist fehlgeschlagen. Die letzte Version bleibt erhalten."
          : "Die Erstellung ist fehlgeschlagen. Es liegt noch keine Version vor.";
        update(reply);
        result = { reply, html: undefined };
      }
      if (signal.aborted) return;
      drafts.delete(side);
      recordBuild(turn, side, result.reply, result.html);
      broadcast();
    }));
    if (signal.aborted) return;
    if (turn.number < 3) {
      startNextTurn(round);
      scheduleTurn();
    } else {
      const verdict = await judge(judgeModel, task, latestHtml(round, "A"), latestHtml(round, "B"), signal, (seconds) => {
        const message = `Die Jury ist nicht erreichbar. Beide Versionen bleiben erhalten. Neuer Versuch in ${seconds} Sekunden.`;
        notifyAll({ type: "error", message });
      });
      if (signal.aborted) return;
      recordVerdict(game, round.number, verdict);
    }
    broadcast();
  }

  function ready(side: Side) {
    if (room.game?.status === "playing") return;
    const [a, b] = room.players;
    const player = side === "A" ? a : b!;
    player.ready = true;
    if (!a.ready || !b?.ready) return;
    if (room.game?.status === "finished") delete room.game;
    const choices = [...tasksById.keys()].filter((id) => !room.game?.rounds.some((r) => r.taskId === id));
    const taskId = choices[randomInt(choices.length)];
    if (room.game) startNextRound(room.game, taskId);
    else startGame(room, taskId);
    a.ready = b.ready = false;
    scheduleTurn();
  }

  function handle(side: Side, command: Command) {
    if (command.type === "leave") return close(side);
    if (command.type === "ready") ready(side);
    else if (command.type === "prompt") {
      const turn = room.game?.rounds.at(-1)?.turns.at(-1);
      if (!turn || turn.deadline !== command.deadline || typeof command.text !== "string"
        || command.text.length > 2000 || !submitPrompt(turn, side, command.text.trim())) {
        return seats.get(side)!({ type: "error", message: "Dieser Prompt konnte nicht abgegeben werden." });
      }
      if (bothSubmitted(turn)) return finishIfDue(turn);
    } else return;
    broadcast();
  }

  return { room, seats, watch, unwatch: (send: Send) => viewers.delete(send), broadcast, handle, close, signal };
}
