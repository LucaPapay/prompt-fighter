import { randomBytes, randomInt } from "node:crypto";
import { items, type ItemUse, type Room, type Side, type Turn } from "../../shared/game.ts";
import { affected, deadlineFor, itemBlocked, opposite, validSabotage } from "../../shared/items.ts";
import { maxPromptLength, resultMs, spinMs } from "../../shared/wheel.ts";
import { playtestMs, turnBreakMs } from "../../shared/timing.ts";
import type { Command, Draft, ServerMessage, Snapshot, Typing } from "../../shared/messages.ts";
import type { LanguageModel } from "ai";
import { nextConstraint } from "../agents/game-master.ts";
import { build } from "../agents/openai.ts";
import type { Capture } from "../jury/screenshots.ts";
import { judge, type Submissions } from "../jury/judge.ts";
import { latestHtml, recordBuild, recordVerdict, revealAt, revealPrompts, roundBrief, startNextRound, startNextTurn, submitPrompt } from "../rounds/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import { challengeWinner, spinWheel } from "../rounds/wheel.ts";
import type { RoomStore } from "../storage/store.ts";
import { roomForPlayer, startGame } from "./rooms.ts";

const reconnectMs = 90_000;
const intermissionMs = 30_000;

export type Send = (message: ServerMessage) => void;

type DuelOptions = {
  /** Testing time between turns. Tests pass 0. */
  breakMs?: number;
  model?: LanguageModel;
  judgeModel?: LanguageModel;
  capture?: Capture;
  masterModel?: LanguageModel;
  powerModel?: LanguageModel;
  turnMs: number;
  storage: RoomStore;
  spin?: typeof spinWheel;
};

export function createDuel(room: Room, host: Send, options: DuelOptions) {
  const { model, judgeModel = model, masterModel = model, powerModel = model, turnMs, storage, spin = spinWheel } = options;
  const pool = model ? items : items.filter((item) => item !== "Power-up");
  const drawItem = () => pool[randomInt(pool.length)];
  const prompts: Submissions = { A: [], B: [] };
  const remainingTasks = new Set(tasksById.keys());
  const seats = new Map<Side, Send>([["A", host]]);
  const tickets = new Map<string, Side>();
  const offline = new Map<Side, NodeJS.Timeout>();
  const viewers = new Set<Send>();
  const drafts = new Map<Side, Draft>();
  const typing = new Map<Side, Typing>();
  const controller = new AbortController();
  const { signal } = controller;
  let timer: NodeJS.Timeout;
  let playtestUntil: number | undefined;
  let skipTesting: (() => void) | undefined;
  let nextRoundAt: number | undefined;

  function snapshot(side: Snapshot["side"]): Snapshot {
    const current = room.game?.rounds.at(-1);
    return {
      type: "state", side, room: roomForPlayer(room, side), now: Date.now(), turnMs, nextRoundAt, playtestUntil,
      offline: [...offline.keys()], task: current && tasksById.get(current.taskId),
      roundTitles: room.game?.status === "finished" ? room.game.rounds.map((r) => tasksById.get(r.taskId)!.title) : undefined,
    };
  }

  function watch(send: Send) {
    viewers.add(send);
    send(snapshot("viewer"));
    for (const draft of drafts.values()) send(draft);
  }

  function issueSeat(side: Side, historyHash?: string) {
    const token = randomBytes(32).toString("hex");
    tickets.set(token, side);
    storage.historyHashes[side] = historyHash;
    seats.get(side)!({ type: "seat", token, code: room.code });
  }

  function disconnect(side: Side, send: Send) {
    if (seats.get(side) !== send) return;
    // Keep the seat occupied while the existing turn and agent jobs continue.
    seats.set(side, () => {});
    offline.set(side, setTimeout(() => {
      close(undefined, "Die Verbindung wurde nicht innerhalb von 90 Sekunden wiederhergestellt.");
    }, reconnectMs));
    sendSnapshots();
  }

  function resume(token: string, send: Send) {
    const side = tickets.get(token);
    if (!side) return;
    clearTimeout(offline.get(side));
    offline.delete(side);
    // A reload can reach us before the previous socket has closed.
    seats.get(side)!({ type: "closed", message: "Dieser Platz ist jetzt in einem anderen Tab aktiv." });
    seats.set(side, send);
    sendSnapshots();
    const update = typing.get(opposite(side));
    if (update) send(update);
    for (const draft of drafts.values()) send(draft);
    return side;
  }

  function broadcast() {
    // Save the authoritative state before redacting prompts for each recipient.
    try {
      storage.save(room);
    } catch (error) {
      console.error("Could not save duel", error instanceof Error ? error.name : "Unknown error");
      return close(undefined, "Der Spielstand konnte nicht gespeichert werden. Der Raum wurde geschlossen.");
    }
    sendSnapshots();
  }

  function sendSnapshots() {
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
    for (const timeout of offline.values()) clearTimeout(timeout);
    offline.clear();
    tickets.clear();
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

  /** Lets both players try their builds. Ends early once both press ready. */
  async function testingTime(ms: number) {
    if (ms <= 0 || signal.aborted) return;
    for (const player of room.players) if (player) player.ready = false;
    playtestUntil = Date.now() + ms;
    sendSnapshots();
    const { promise, resolve } = Promise.withResolvers<void>();
    skipTesting = resolve;
    const timeout = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => resolve(), { once: true });
    await promise;
    clearTimeout(timeout);
    skipTesting = undefined;
    playtestUntil = undefined;
    for (const player of room.players) if (player) player.ready = false;
  }

  function scheduleTurn() {
    const turn = room.game!.rounds.at(-1)!.turns.at(-1)!;
    turn.wheel = spin(Date.now() + spinMs + resultMs);
    turn.deadline = turn.wheel.opensAt + turnMs;
    for (const player of room.players) {
      if (!player) continue;
      if (player.powerUpPending) {
        turn.entries[player.side].poweredUp = true;
        delete player.powerUpPending;
      }
    }
    timer = setTimeout(() => finishIfDue(turn), turn.deadline - Date.now());
  }

  function finishIfDue(turn: Turn) {
    if (signal.aborted || turn.revealed || turn !== room.game?.rounds.at(-1)?.turns.at(-1)) return;
    clearTimeout(timer);
    const now = Date.now();
    const reveal = revealAt(turn);
    if (now < reveal) {
      timer = setTimeout(() => finishIfDue(turn), reveal - now);
      return;
    }
    const winner = turn.wheel && challengeWinner(turn.wheel, turn);
    // Record the actual submissions before reveal appends any sabotage.
    prompts.A.push(turn.entries.A.prompt ?? null);
    prompts.B.push(turn.entries.B.prompt ?? null);
    const jobs = revealPrompts(turn, now);
    typing.clear();
    if (winner) {
      const item = drawItem();
      turn.reward = { side: winner, item };
      room.players[winner === "A" ? 0 : 1]!.inventory.push(item);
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
    // Start both agents on the same clock, including any retry. The jury is independent.
    const buildSignal = AbortSignal.any([signal, AbortSignal.timeout(45_000)]);
    await Promise.all(jobs.map(async ({ side }) => {
      function update(reply: string, html?: string) {
        const draft: Draft = { type: "draft", side, deadline: turn.deadline, reply, html };
        drafts.set(side, draft);
        notifyAll(draft);
      }

      let result;
      try {
        const agent = turn.entries[side].poweredUp ? powerModel : model;
        result = await build(agent, round.turns, side, buildSignal, update);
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
    const brief = roundBrief(round);
    if (turn.number < 3) {
      // The game master writes the next requirement while both players test.
      const [constraint] = await Promise.all([
        nextConstraint(masterModel, { task: brief.task, constraints: brief.constraints, builds: [brief.a, brief.b] }, signal),
        testingTime(options.breakMs ?? turnBreakMs),
      ]);
      if (signal.aborted) return;
      startNextTurn(round, Date.now(), constraint);
      scheduleTurn();
    } else {
      // The jury runs during the playtest. Only the reveal waits for both to finish.
      const testing = brief.a || brief.b ? testingTime(playtestMs) : Promise.resolve();
      const verdict = await judge(judgeModel, { ...brief, prompts, capture: options.capture }, signal, (seconds) => {
        const message = `Die Jury ist nicht erreichbar. Beide Versionen bleiben erhalten. Neuer Versuch in ${seconds} Sekunden.`;
        notifyAll({ type: "error", message });
      });
      if (signal.aborted) return;
      await testing;
      if (signal.aborted) return;
      recordVerdict(game, round.number, verdict);
      if (game.status === "between-rounds") {
        nextRoundAt = Date.now() + intermissionMs;
        timer = setTimeout(() => {
          beginRound();
          broadcast();
        }, intermissionMs);
      }
    }
    broadcast();
  }

  function ready(side: Side) {
    const [a, b] = room.players;
    const player = side === "A" ? a : b!;
    if (room.game?.status === "playing") {
      if (!skipTesting) return;
      player.ready = true;
      if (a.ready && b?.ready) skipTesting();
      return;
    }
    player.ready = true;
    if (a.ready && b?.ready) beginRound();
  }

  function beginRound() {
    prompts.A = [];
    prompts.B = [];
    clearTimeout(timer);
    nextRoundAt = undefined;
    const lastTask = room.game?.rounds.at(-1)?.taskId;
    if (room.game?.status === "finished") delete room.game;
    // Keep the draw across rematches. A refill can fall in the middle of a match.
    if (!remainingTasks.size) {
      for (const id of tasksById.keys()) remainingTasks.add(id);
    }
    const choices = [...remainingTasks].filter((id) =>
      id !== lastTask && !room.game?.rounds.some((round) => round.taskId === id));
    const taskId = choices[randomInt(choices.length)];
    remainingTasks.delete(taskId);
    if (room.game) startNextRound(room.game, taskId);
    else {
      startGame(room, taskId);
      for (const player of room.players) player?.inventory.push(drawItem());
    }
    for (const player of room.players) if (player) player.ready = false;
    scheduleTurn();
  }

  function shareLength(side: Side, deadline: number, length: number) {
    // Keep only the count for a returning opponent. Never forward the incoming payload.
    const update: Typing = { type: "typing", deadline, length };
    typing.set(side, update);
    seats.get(opposite(side))!(update);
  }

  function handle(side: Side, command: Command) {
    if (command.type === "leave") return close(side);
    if (command.type === "ready") {
      ready(side);
      return broadcast();
    }
    if (command.type !== "item" && command.type !== "prompt" && command.type !== "typing") return;
    const round = room.game?.rounds.at(-1);
    const turn = round?.turns.at(-1);
    const error = (message: string) => seats.get(side)!({ type: "error", message });
    if (!round || !turn || turn.revealed || turn.deadline !== command.deadline) {
      if (command.type !== "typing") error("Dieser Zug ist nicht mehr offen.");
      return;
    }

    const now = Date.now();
    if (turn.wheel && now < turn.wheel.opensAt) return error("Das Rad dreht sich noch.");
    const other = opposite(side);
    if (command.type === "typing") {
      if (turn.entries[side].prompt || now >= deadlineFor(turn, side)) return;
      if (affected(turn, side, "Spion")) {
        if ("text" in command && typeof command.text === "string" && command.text.length <= maxPromptLength) {
          seats.get(other)!({ type: "spy", deadline: turn.deadline, text: command.text });
        }
      } else if ("length" in command && Number.isInteger(command.length) && command.length >= 0 && command.length <= maxPromptLength) {
        shareLength(side, turn.deadline, command.length);
      }
      return;
    }

    if (command.type === "prompt") {
      if (typeof command.text !== "string" || command.text.length > maxPromptLength
        || !submitPrompt(turn, side, command.text.trim(), now)) {
        return error("Dieser Prompt konnte nicht abgegeben werden.");
      }
      const length = turn.entries[side].prompt!.length;
      if (!affected(turn, side, "Spion") && typing.get(side)?.length !== length && now < revealAt(turn)) {
        shareLength(side, turn.deadline, length);
      }
    } else {
      const player = room.players[side === "A" ? 0 : 1]!;
      const inventory = player.inventory;
      const index = inventory.indexOf(command.item);
      if (index < 0) return error("Dieses Item ist nicht verfügbar.");
      const submitted = { A: !!turn.entries.A.prompt, B: !!turn.entries.B.prompt };
      const blocked = itemBlocked(round, side, command.item, submitted, now);
      if (blocked) return error(blocked);
      const use: ItemUse = { by: side, item: command.item };
      switch (command.item) {
        case "Spion":
          typing.delete(other);
          break;
        case "Power-up":
          player.powerUpPending = true;
          break;
        case "Sabotage":
          if (typeof command.text !== "string" || !validSabotage(command.text)) {
            return error("Sabotage erfordert einen Zusatz mit maximal zehn Wörtern und 200 Zeichen.");
          }
          use.text = command.text.trim();
          break;
        case "Zeitdruck":
          use.deadline = now + 20_000;
          break;
        case "Zeitpolster":
          use.deadline = deadlineFor(turn, side) + 60_000;
          break;
      }
      inventory.splice(index, 1);
      turn.uses.push(use);
    }
    // A changed clock or a submission can move the reveal in either direction.
    finishIfDue(turn);
    if (!turn.revealed) broadcast();
  }

  return { room, seats, issueSeat, disconnect, resume, watch, unwatch: (send: Send) => viewers.delete(send), broadcast, handle, close, signal };
}
