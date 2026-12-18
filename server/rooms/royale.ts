import type { LanguageModel } from "ai";
import { randomBytes, randomInt } from "node:crypto";
import type { Task } from "../../shared/game.ts";
import type { Command, LobbyRoom } from "../../shared/messages.ts";
import { maxPlayers, minPlayers, type RoyaleEntry, type RoyalePhase, type RoyaleState } from "../../shared/royale.ts";
import { maxPromptLength } from "../../shared/wheel.ts";
import { nextConstraint } from "../agents/game-master.ts";
import { buildEntries } from "../agents/openai.ts";
import { tasksById } from "../rounds/tasks.ts";
import type { Send } from "./duel.ts";

type Seat = {
  id: number;
  name: string;
  token: string;
  send: Send;
  offline?: NodeJS.Timeout;
  wins: number;
  ready: boolean;
  entries: RoyaleEntry[];
  draft?: RoyaleState["draft"];
  ballot?: number[];
};

type Options = {
  model?: LanguageModel;
  turnMs: number;
  updateLobby: () => void;
};

function latest(player: Seat) {
  return player.entries.findLast((entry) => entry.html)?.html;
}

export function createRoyale(code: string, { model, turnMs, updateLobby }: Options) {
  const players: Seat[] = [];
  const viewers = new Set<Send>();
  const controller = new AbortController();
  const { signal } = controller;
  let nextId = 1;
  let phase: RoyalePhase = "lobby";
  let timer: NodeJS.Timeout;
  let deadline: number | undefined;
  const lastDeadline = new Map<RoyalePhase, number>();
  let round = 0;
  let turn = 0;
  let task: Task | undefined;
  const used = new Set<string>();
  let constraints: string[] = [];
  let order: Seat[] = [];
  let showing = 0;
  let candidates: number[] = [];
  let votes: number[] = [];
  let runoff: number[] | undefined;
  let winner: number | undefined;
  let byLot = false;
  let voteLimit = 1;

  function listing(): LobbyRoom {
    return { code, host: players[0].name, royale: { count: players.length, started: phase !== "lobby" } };
  }

  function snapshot(me?: Seat): RoyaleState {
    const result = phase === "results" || phase === "finished";
    const voting = phase === "vote" || phase === "runoff";
    const privateTurn = phase === "prompt" || phase === "building" || phase === "planning";
    const visible = phase === "showcase" ? [showing] : voting ? candidates : result ? order.map((_, i) => i) : [];
    return {
      type: "royale", code, me: me?.id ?? "viewer", phase, now: Date.now(), deadline,
      round, turn, task, constraints: [...constraints],
      players: players.map(({ id, name, wins, ready, offline, entries }) => {
        const entry = entries.at(-1);
        const submitted = !!entry?.prompt;
        return { id, name, wins, ready, offline: !!offline, submitted,
          building: phase === "building" && submitted && entry?.agentReply === undefined };
      }),
      chat: privateTurn && me ? me.entries.map(({ prompt, agentReply }) => ({ prompt, agentReply })) : [],
      preview: privateTurn && me ? latest(me) : undefined,
      draft: me?.draft,
      showing, buildCount: order.length,
      builds: visible.map((index) => ({ index, html: latest(order[index])! })),
      ownBuild: me && (voting || phase === "showcase") ? order.indexOf(me) : undefined,
      voteLimit, voted: !!me?.ballot,
      results: result ? order.map(({ id, name }, index) => ({ index, id, author: name, votes: votes[index], runoff: runoff?.[index] })) : undefined,
      winner, byLot,
      winningPrompts: winner === undefined ? undefined : order[winner].entries.map((entry) => entry.prompt ?? null),
    };
  }

  function broadcast() {
    for (const player of players) player.send(snapshot(player));
    if (viewers.size) {
      const state = snapshot();
      for (const send of viewers) send(state);
    }
  }

  function close(message = "Battle Royale wurde beendet.") {
    if (signal.aborted) return;
    clearTimeout(timer);
    controller.abort();
    for (const player of players) {
      clearTimeout(player.offline);
      player.send({ type: "closed", message });
    }
    for (const send of viewers) send({ type: "closed", message });
    viewers.clear();
  }

  function join(name: string, send: Send) {
    if (phase !== "lobby" || players.length >= maxPlayers) {
      send({ type: "error", message: "Dieser Raum ist voll oder spielt bereits." });
      return false;
    }
    const token = randomBytes(32).toString("hex");
    players.push({ id: nextId++, name, token, send, ready: false, wins: 0, entries: [] });
    send({ type: "seat", token, code });
    broadcast();
    updateLobby();
    return true;
  }

  function watch(send: Send) {
    viewers.add(send);
    send(snapshot());
  }

  function resume(token: string, send: Send) {
    const player = players.find((p) => p.token === token);
    if (!player) return false;
    clearTimeout(player.offline);
    delete player.offline;
    player.send({ type: "closed", message: "Dieser Platz ist jetzt in einem anderen Tab aktiv." });
    player.send = send;
    broadcast();
    return true;
  }

  function remove(player: Seat) {
    clearTimeout(player.offline);
    players.splice(players.indexOf(player), 1);
    if (!players.length || (phase !== "lobby" && phase !== "finished" && players.length < minPlayers)) {
      close("Zu wenige Spieler für Battle Royale.");
      return player.send({ type: "closed", message: "" });
    }
    player.send({ type: "closed", message: "" });
    updateLobby();
    advanceIfReady();
  }

  function disconnect(send: Send) {
    if (signal.aborted || viewers.delete(send)) return;
    const player = players.find((p) => p.send === send);
    if (!player) return;
    player.offline = setTimeout(() => remove(player), 90_000);
    broadcast();
  }

  function transition(next: RoyalePhase, duration?: number, onTimeout?: () => void) {
    clearTimeout(timer);
    phase = next;
    deadline = undefined;
    for (const player of players) player.ready = false;
    if (duration !== undefined && onTimeout) {
      // Deadlines also identify commands, even when everyone skips in the same millisecond.
      deadline = Math.max(Date.now() + duration, (lastDeadline.get(next) ?? 0) + 1);
      lastDeadline.set(next, deadline);
      timer = setTimeout(onTimeout, deadline - Date.now());
    }
    broadcast();
  }

  function beginRound() {
    if (phase === "finished") {
      round = 0;
      used.clear();
      for (const player of players) player.wins = 0;
    }
    const options = [...tasksById.values()].filter((item) => item.id !== task?.id && !used.has(item.id));
    if (!options.length) return close("Keine weitere Aufgabe verfügbar.");
    task = options[randomInt(options.length)];
    used.add(task.id);
    round++;
    turn = 0;
    constraints = [];
    order = [];
    showing = 0;
    candidates = [];
    votes = [];
    runoff = undefined;
    winner = undefined;
    byLot = false;
    for (const player of players) player.entries = [];
    beginTurn();
    updateLobby();
  }

  function beginTurn() {
    turn++;
    for (const player of players) player.entries.push({});
    transition("prompt", turnMs, startBuilds);
  }

  function startBuilds() {
    transition("building");
    finishTurn().catch((error) => {
      if (signal.aborted) return;
      console.error("Battle Royale failed", error instanceof Error ? error.name : "Unknown error");
      close("Fehler beim Erstellen der Runde.");
    });
  }

  async function finishTurn() {
    const budget = AbortSignal.any([signal, AbortSignal.timeout(45_000)]);
    await Promise.all(players.map(async (player) => {
      const entry = player.entries.at(-1)!;
      if (!entry.prompt) return;
      try {
        const result = await buildEntries(model, player.entries, turn, budget, (reply, html) => {
          if (!players.includes(player) || signal.aborted) return;
          player.draft = { reply, html };
          player.send(snapshot(player));
        });
        entry.agentReply = result.reply;
        entry.html = result.html;
      } catch {
        entry.agentReply = latest(player) ? "Fehler beim Erstellen. Die letzte Version bleibt erhalten." : "Fehler beim Erstellen der ersten Version.";
      }
      delete player.draft;
      if (!signal.aborted) broadcast();
    }));
    if (signal.aborted) return;
    if (turn < 3) {
      transition("planning");
      const constraint = await nextConstraint(model, { task: task!, constraints, builds: players.map(latest) }, signal);
      if (signal.aborted) return;
      constraints.push(constraint);
      return beginTurn();
    }
    order = players.filter(latest);
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    candidates = order.map((_, index) => index);
    votes = order.map(() => 0);
    if (!order.length) return award();
    transition("showcase", 15_000, nextBuild);
  }

  function nextBuild() {
    if (showing + 1 < order.length) {
      showing++;
      return transition("showcase", 15_000, nextBuild);
    }
    candidates = candidates.filter((i) => players.includes(order[i]));
    if (candidates.length <= 1) return award(candidates[0]);
    // Freeze the ballot size even if a player leaves during voting.
    voteLimit = players.length >= 5 && candidates.length >= 3 ? 2 : 1;
    transition("vote", 20_000, countVotes);
  }

  function countVotes() {
    const totals = order.map(() => 0);
    for (const player of players) {
      for (const index of player.ballot ?? []) totals[index]++;
      delete player.ballot;
    }
    if (phase === "runoff") runoff = totals;
    else votes = totals;
    candidates = candidates.filter((i) => players.includes(order[i]));
    if (!candidates.length) return award();
    const best = Math.max(...candidates.map((i) => totals[i]));
    candidates = candidates.filter((i) => totals[i] === best);
    if (candidates.length > 1 && phase === "vote") {
      voteLimit = 1;
      return transition("runoff", 10_000, countVotes);
    }
    byLot = candidates.length > 1;
    award(candidates[randomInt(candidates.length)]);
  }

  function award(index?: number) {
    winner = index;
    if (index === undefined) used.delete(task!.id);
    else if (++order[index].wins === 2) return transition("finished");
    transition("results", 30_000, beginRound);
  }

  function advanceIfReady() {
    if (phase === "prompt" && players.every((p) => p.entries.at(-1)?.prompt)) return startBuilds();
    if (phase === "showcase" && players.every((p) => p.ready)) return nextBuild();
    if ((phase === "vote" || phase === "runoff") && players.every((p) => p.ballot)) return countVotes();
    if ((phase === "results" || phase === "finished") && players.length >= minPlayers && players.every((p) => p.ready)) return beginRound();
    broadcast();
  }

  function handle(send: Send, command: Command) {
    const player = players.find((p) => p.send === send);
    const error = (message: string) => send({ type: "error", message });
    if (!player) {
      if (command.type === "leave" && viewers.delete(send)) return send({ type: "closed", message: "" });
      return error("Im Zuschauermodus sind keine Spielzüge möglich.");
    }
    if (command.type === "leave") return remove(player);
    if (command.type === "start" && phase === "lobby" && player === players[0]) {
      if (players.length < minPlayers || !players.every((p) => !p.offline && (p === player || p.ready))) {
        return error("Mindestens drei Spieler und alle Gäste müssen bereit sein.");
      }
      return beginRound();
    }
    if (command.type === "ready" && (phase === "lobby" || phase === "results" || phase === "finished")) {
      if (player.ready) return;
      player.ready = true;
      if (phase !== "lobby" && !players.every((p) => p.ready)) return send(snapshot(player));
      return advanceIfReady();
    }
    if (!("deadline" in command) || deadline === undefined || command.deadline !== deadline || Date.now() >= deadline) {
      return error("Diese Aktion ist nicht mehr verfügbar.");
    }
    if (phase === "prompt" && command.type === "prompt") {
      const entry = player.entries.at(-1)!;
      if (entry.prompt || typeof command.text !== "string" || !command.text.trim() || command.text.length > maxPromptLength) {
        return error("Dieser Prompt konnte nicht abgegeben werden.");
      }
      entry.prompt = command.text.trim();
    } else if (phase === "showcase" && command.type === "skip") {
      if (player.ready) return;
      player.ready = true;
      if (!players.every((p) => p.ready)) return send(snapshot(player));
    } else if ((phase === "vote" || phase === "runoff") && command.type === "vote") {
      const { choices } = command;
      if (player.ballot || !Array.isArray(choices) || choices.length !== voteLimit || new Set(choices).size !== choices.length
        || !choices.every((i) => candidates.includes(i) && order[i] !== player)) {
        return error("Ungültige Stimmabgabe.");
      }
      player.ballot = choices;
      // Ballots are private. Avoid re-sending every build to everyone per vote.
      if (!players.every((p) => p.ballot)) return send(snapshot(player));
    } else return error("Diese Aktion ist nicht verfügbar.");
    advanceIfReady();
  }

  return { listing, join, watch, resume, disconnect, handle, close, signal };
}
