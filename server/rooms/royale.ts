import type { LanguageModel } from "ai";
import { randomBytes, randomInt } from "node:crypto";
import { type Task } from "../../shared/game.ts";
import type { Command, LobbyRoom } from "../../shared/messages.ts";
import { maxPlayers, minPlayers, royaleRounds, royaleSectors, type RoyaleRule, type RoyaleWheel, type RoyaleEntry, type RoyalePhase, type RoyaleState } from "../../shared/royale.ts";
import { challengePoints, votesPerPlayer } from "../rounds/royale.ts";
import { maxPromptLength, resultMs, spinMs } from "../../shared/wheel.ts";
import { build } from "../agents/openai.ts";
import { tasksById } from "../rounds/tasks.ts";
import type { Send } from "./duel.ts";

type Seat = {
  id: number;
  name: string;
  token: string;
  send: Send;
  offline?: NodeJS.Timeout;
  points: number;
  lastBuild?: { taskTitle: string; html: string };
  ready: boolean;
  entry: RoyaleEntry;
  draft?: RoyaleState["draft"];
  ballot?: number[];
};

type Options = {
  model?: LanguageModel;
  draw?: (rules: RoyaleRule[]) => RoyaleRule;
  turnMs: number;
  updateLobby: () => void;
};

function shuffle(players: Seat[]) {
  for (let i = players.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [players[i], players[j]] = [players[j], players[i]];
  }
}

export function createRoyale(code: string, { model, turnMs, updateLobby, draw = (rules) => rules[randomInt(rules.length)] }: Options) {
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
  let wheel: RoyaleWheel | undefined;
  const drawn = new Set<RoyaleRule>();
  let submissions: { id: number; prompt: string }[] = [];
  let champion: number | undefined;
  let results: RoyaleState["results"];
  let task: Task | undefined;
  const used = new Set<string>();
  let order: Seat[] = [];
  let showing = 0;
  let candidates: number[] = [];
  let finalists: Seat[] = [];
  let byLot = false;
  let voteLimit = 1;

  function listing(): LobbyRoom {
    return { code, host: players[0].name, royale: { count: players.length, started: phase !== "lobby" } };
  }

  function snapshot(me?: Seat): RoyaleState {
    const result = phase === "results" || phase === "finished";
    const voting = phase === "vote" || phase === "runoff";
    const privateTurn = phase === "prompt" || phase === "building";
    const visible = phase === "showcase" ? [showing] : voting ? candidates : result ? order.map((_, i) => i) : [];
    const runoff = phase === "runoff";
    return {
      type: "royale", code, me: me?.id ?? "viewer", phase, now: Date.now(), deadline,
      round, task, wheel, champion,
      players: players.map(({ id, name, points, ready, offline, entry }) => {
        const submitted = !!entry.prompt;
        return { id, name, points, ready, offline: !!offline, submitted,
          building: phase === "building" && submitted && entry.agentReply === undefined };
      }),
      chat: privateTurn && me ? [{ prompt: me.entry.prompt, agentReply: me.entry.agentReply }] : [],
      preview: privateTurn && me ? me.entry.html : undefined,
      draft: me?.draft,
      showing, buildCount: order.length,
      builds: visible.map((index) => runoff
        ? { index, ...finalists[index].lastBuild! }
        : { index, html: order[index].entry.html! }),
      ownBuild: me && (voting || phase === "showcase") ? (runoff ? finalists : order).indexOf(me) : undefined,
      voteLimit, voted: !!me?.ballot,
      results: result ? results : undefined, byLot,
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
    players.push({ id: nextId++, name, token, send, ready: false, points: 0, entry: {} });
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
      // A late ballot from the main vote must never become a runoff vote.
      if (next === "runoff" && deadline === lastDeadline.get("vote")) deadline++;
      lastDeadline.set(next, deadline);
      timer = setTimeout(onTimeout, deadline - Date.now());
    }
    broadcast();
  }

  function beginRound() {
    if (phase === "finished") {
      round = 0;
      used.clear();
      drawn.clear();
      champion = undefined;
      for (const player of players) {
        player.points = 0;
        delete player.lastBuild;
      }
    }
    const options = [...tasksById.values()].filter((item) => item.id !== task?.id && !used.has(item.id));
    if (!options.length) return close("Keine weitere Aufgabe verfügbar.");
    task = options[randomInt(options.length)];
    used.add(task.id);
    round++;
    order = [];
    showing = 0;
    candidates = [];
    submissions = [];
    results = undefined;
    finalists = [];
    byLot = false;
    for (const player of players) player.entry = {};
    const rules = royaleSectors.filter((rule) => !drawn.has(rule));
    const rule = draw(rules);
    drawn.add(rule);
    wheel = { rule, opensAt: Date.now() + spinMs + resultMs };
    transition("prompt", spinMs + resultMs + turnMs, startBuilds);
    updateLobby();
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
      const entry = player.entry;
      if (!entry.prompt) return;
      try {
        const result = await build(model, entry.prompt, budget, (reply, html, progress) => {
          if (!players.includes(player) || signal.aborted) return;
          player.draft = { reply, html, progress };
          player.send(snapshot(player));
        });
        entry.agentReply = result.reply;
        entry.html = result.html;
      } catch {
        entry.agentReply = "Die Erstellung ist fehlgeschlagen.";
      }
      delete player.draft;
      if (!signal.aborted) broadcast();
    }));
    if (signal.aborted) return;
    order = players.filter((p) => p.entry.html);
    shuffle(order);
    for (const player of order) player.lastBuild = { taskTitle: task!.title, html: player.entry.html! };
    candidates = order.map((_, index) => index);
    if (!order.length) return countVotes();
    transition("showcase", 15_000, nextBuild);
  }

  function nextBuild() {
    if (showing + 1 < order.length) {
      showing++;
      return transition("showcase", 15_000, nextBuild);
    }
    candidates = candidates.filter((i) => players.includes(order[i]));
    if (!candidates.length) return countVotes();
    voteLimit = votesPerPlayer(players.length, candidates.length);
    // With only one submission its author has no eligible choice.
    if (candidates.length === 1) order[candidates[0]].ballot = [];
    transition("vote", 20_000, countVotes);
  }

  function countVotes() {
    const runoff = phase === "runoff";
    const ballot = runoff ? finalists : order;
    const totals = ballot.map(() => 0);
    for (const player of players) {
      for (const index of player.ballot ?? []) totals[index]++;
      delete player.ballot;
    }
    if (runoff) {
      const remaining = candidates.filter((i) => players.includes(finalists[i]));
      for (const index of candidates) {
        results!.find((row) => row.id === finalists[index].id)!.runoff = totals[index];
      }
      if (remaining.length) {
        const best = Math.max(...remaining.map((i) => totals[i]));
        const tied = remaining.filter((i) => totals[i] === best);
        byLot = tied.length > 1;
        champion = finalists[tied[randomInt(tied.length)]].id;
        results!.sort((a, b) => Number(b.id === champion) - Number(a.id === champion));
      }
      return transition("finished");
    }

    const adjustments = challengePoints(wheel!.rule, submissions);
    results = players.map((player) => {
      const index = order.indexOf(player);
      const votes = index < 0 ? 0 : totals[index];
      const adjustment = adjustments.get(player.id);
      const bonus = adjustment?.bonus ?? 0;
      player.points += votes + bonus;
      return {
        id: player.id, name: player.name, index: index < 0 ? undefined : index,
        votes, bonus, detail: adjustment?.detail, points: player.points,
      };
    }).sort((a, b) => b.points - a.points);

    const bestRound = Math.max(...results.map((row) => row.votes + row.bonus));
    for (const row of results) {
      if (row.index !== undefined && row.votes + row.bonus === bestRound) {
        row.winningPrompt = order[row.index].entry.prompt;
      }
    }
    if (round < royaleRounds) return transition("results", 30_000, beginRound);

    // Keep round five intact. The deciding ballot uses each finalist's last playable entry.
    const eligible = players.filter((p) => p.lastBuild);
    const high = Math.max(...eligible.map((p) => p.points));
    finalists = eligible.filter((p) => p.points === high);
    if (finalists.length < 2) {
      champion = finalists[0]?.id;
      return transition("finished");
    }
    shuffle(finalists);
    candidates = finalists.map((_, i) => i);
    voteLimit = 1;
    transition("runoff", 10_000, countVotes);
  }

  function advanceIfReady() {
    if (phase === "prompt" && players.every((p) => p.entry.prompt)) return startBuilds();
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
      if (Date.now() < wheel!.opensAt) return error("Das Rad dreht sich noch.");
      const entry = player.entry;
      if (entry.prompt || typeof command.text !== "string" || !command.text.trim() || command.text.length > maxPromptLength) {
        return error("Dieser Prompt konnte nicht abgegeben werden.");
      }
      entry.prompt = command.text.trim();
      submissions.push({ id: player.id, prompt: entry.prompt });
    } else if (phase === "showcase" && command.type === "skip") {
      if (player.ready) return;
      player.ready = true;
      if (!players.every((p) => p.ready)) return send(snapshot(player));
    } else if ((phase === "vote" || phase === "runoff") && command.type === "vote") {
      const { choices } = command;
      const ballot = phase === "runoff" ? finalists : order;
      if (player.ballot || !Array.isArray(choices) || choices.length !== voteLimit || new Set(choices).size !== choices.length
        || !choices.every((i) => candidates.includes(i) && ballot[i] !== player)) {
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
