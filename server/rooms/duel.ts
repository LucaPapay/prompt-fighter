import { randomInt } from "node:crypto";
import type { Room, Side } from "../../shared/game.ts";
import type { Command, ServerMessage } from "../../shared/messages.ts";
import type { LanguageModel } from "ai";
import { build } from "../agents/openai.ts";
import { judge } from "../jury/judge.ts";
import { latestHtml, recordBuild, recordVerdict, revealPrompts, startNextRound, startNextTurn, submitPrompt } from "../rounds/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import { roomForPlayer, startGame } from "./rooms.ts";

export type Send = (message: ServerMessage) => void;

export function createDuel(room: Room, host: Send, model: LanguageModel | undefined, turnMs: number) {
  const seats = new Map<Side, Send>([["A", host]]);
  const controller = new AbortController();
  const { signal } = controller;
  let timer: NodeJS.Timeout;

  function broadcast() {
    const current = room.game?.rounds.at(-1);
    for (const [side, send] of seats) {
      send({ type: "state", side, room: roomForPlayer(room, side), now: Date.now(), turnMs,
        task: current && tasksById.get(current.taskId) });
    }
  }

  function close(leaver?: Side) {
    clearTimeout(timer);
    controller.abort();
    for (const [side, send] of seats) {
      const message = !leaver ? "Fehler beim Erstellen oder Bewerten. Bitte ein neues Spiel starten."
        : side === leaver ? "" : "Die Gegenseite hat den Raum verlassen.";
      send({ type: "closed", message });
    }
    seats.clear();
  }

  function scheduleTurn() {
    const turn = room.game!.rounds.at(-1)!.turns.at(-1)!;
    turn.deadline = Date.now() + turnMs;
    timer = setTimeout(() => {
      finishTurn().catch((error) => {
        if (signal.aborted) return;
        console.error("Duel failed", error instanceof Error ? error.name : "Unknown error");
        close();
      });
    }, turnMs);
  }

  async function finishTurn() {
    const game = room.game!;
    const round = game.rounds.at(-1)!;
    const turn = round.turns.at(-1)!;
    const task = tasksById.get(round.taskId)!;
    const remaining = turn.deadline - Date.now();
    if (remaining > 0) {
      timer = setTimeout(() => void finishTurn().catch(() => close()), remaining);
      return;
    }
    const jobs = revealPrompts(turn);
    broadcast();
    await Promise.all(jobs.map(async ({ side }) => {
      const { reply, html } = await build(model, task, round, side, signal, (reply, html) => {
        for (const send of seats.values()) send({ type: "draft", side, deadline: turn.deadline, reply, html });
      });
      if (signal.aborted) return;
      recordBuild(turn, side, reply, html);
      broadcast();
    }));
    if (signal.aborted) return;
    if (turn.number < 3) {
      startNextTurn(round);
      scheduleTurn();
    } else {
      const verdict = await judge(model, task, latestHtml(round, "A"), latestHtml(round, "B"), signal);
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
    } else return;
    broadcast();
  }

  return { room, seats, broadcast, handle, close, signal };
}
