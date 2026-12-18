import { randomBytes } from "node:crypto";
import type { LanguageModel } from "ai";
import {
  bluffRounds, countWords, maxPlayers, maxWords, minOptions, normalizeAnswer, points, revealMs, tooClose, voteMs, writeMs,
  type BluffPhase, type BluffQuestion, type BluffServerMessage, type BluffState, type RevealedOption,
} from "../../shared/bluff.ts";
import { generateAnswers, type Answers } from "./ai.ts";
import { personas, plainShare, prompts, type BluffPrompt, type Persona } from "./content.ts";

export type Send = (message: BluffServerMessage) => void;

type Seat = {
  id: string;
  name: string;
  token: string;
  score: number;
  send?: Send;
  answer?: string;
  vote?: string;
};

export type Timing = { writeMs: number; voteMs: number; revealMs: number };

const id = () => randomBytes(6).toString("hex");

function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Truth, distinct player fakes and as many AI decoys as needed to reach `minOptions`. */
export function buildOptions(truth: string, fakes: { player: string; text: string }[], decoys: string[]): RevealedOption[] {
  const options: RevealedOption[] = [{ id: id(), text: normalizeAnswer(truth), kind: "truth", authors: [], voters: [] }];
  const find = (text: string) => options.find((option) => option.text === text);
  for (const fake of fakes) {
    const text = normalizeAnswer(fake.text);
    if (!text || tooClose(text, truth)) continue;
    const same = find(text);
    if (same?.kind === "player") same.authors.push(fake.player);
    else if (!same) options.push({ id: id(), text, kind: "player", authors: [fake.player], voters: [] });
  }
  for (const decoy of decoys) {
    if (options.length >= minOptions) break;
    const text = normalizeAnswer(decoy);
    if (text && !find(text) && !tooClose(text, truth)) options.push({ id: id(), text, kind: "decoy", authors: [], voters: [] });
  }
  return shuffle(options);
}

/** Points per player for one round. Voters must already be filled in. */
export function scoreRound(options: RevealedOption[]) {
  const gains: Record<string, number> = {};
  const add = (player: string, amount: number) => { gains[player] = (gains[player] ?? 0) + amount; };
  for (const option of options) {
    for (const voter of option.voters) {
      if (option.kind === "truth") add(voter, points.truth);
      else if (option.kind === "decoy") add(voter, points.decoy);
      else for (const author of option.authors) if (author !== voter) add(author, points.fooled);
    }
  }
  return gains;
}

export function createBluffRoom(code: string, options: {
  model?: LanguageModel;
  timing?: Timing;
  generate?: typeof generateAnswers;
  onChange: () => void;
  onClose: () => void;
}) {
  const { model, timing = { writeMs, voteMs, revealMs }, generate = generateAnswers, onChange, onClose } = options;
  const seats = new Map<string, Seat>();
  const abort = new AbortController();
  let hostId = "";
  let phase: BluffPhase = "lobby";
  let round = 0;
  let deadline: number | undefined;
  let timer: NodeJS.Timeout | undefined;
  let emptySince: NodeJS.Timeout | undefined;
  let question: BluffQuestion | undefined;
  let answers: Answers | undefined;
  let pending: Promise<void> | undefined;
  let waiting = false;
  let revealed: RevealedOption[] | undefined;
  let gains: Record<string, number> = {};
  const used = new Set<BluffPrompt>();

  const players = () => [...seats.values()];
  const connected = () => players().filter((seat) => seat.send);

  function view(seat: Seat): BluffState {
    return {
      code, phase, hostId, you: seat.id, round, rounds: bluffRounds, deadline, question, waiting,
      players: players().map((other) => ({
        id: other.id, name: other.name, score: other.score, connected: !!other.send,
        done: phase === "writing" ? !!other.answer : phase === "voting" ? !!other.vote : false,
      })),
      answer: phase === "writing" ? seat.answer : undefined,
      options: phase === "voting" ? revealed?.map(({ id, text }) => ({ id, text })) : undefined,
      vote: phase === "voting" ? seat.vote : undefined,
      mine: phase === "voting" ? revealed?.find((option) => option.authors.includes(seat.id))?.id : undefined,
      reveal: phase === "reveal" && revealed ? { options: revealed, gains } : undefined,
    };
  }

  function broadcast() {
    const now = Date.now();
    for (const seat of seats.values()) seat.send?.({ type: "state", state: view(seat), now });
  }

  function schedule(ms: number, next: () => void) {
    clearTimeout(timer);
    deadline = Date.now() + ms;
    timer = setTimeout(next, ms);
  }

  function pickQuestion() {
    if (used.size === prompts.length) used.clear();
    const fresh = prompts.filter((prompt) => !used.has(prompt));
    const prompt = fresh[Math.floor(Math.random() * fresh.length)];
    used.add(prompt);
    const persona: Persona | undefined = Math.random() < plainShare ? undefined : personas[Math.floor(Math.random() * personas.length)];
    return { prompt, persona };
  }

  function nextRound() {
    clearTimeout(timer);
    round++;
    revealed = undefined;
    gains = {};
    for (const seat of seats.values()) { seat.answer = undefined; seat.vote = undefined; }
    if (round > bluffRounds) {
      phase = "final";
      deadline = undefined;
      question = undefined;
      return broadcast();
    }
    const { prompt, persona } = pickQuestion();
    question = { prompt: prompt.text, persona: persona && { name: persona.name, emoji: persona.emoji } };
    answers = undefined;
    waiting = false;
    const thisRound = round;
    pending = generate(model, prompt, persona, abort.signal)
      .catch((error) => {
        if (abort.signal.aborted) throw error;
        console.error("Bluff answer failed", error instanceof Error ? error.message : error);
        return { answer: prompt.fallback, decoys: [...prompt.decoys] };
      })
      .then((result) => {
        if (round !== thisRound) return;
        answers = result;
        if (waiting) endWriting();
      }, () => {});
    phase = "writing";
    schedule(timing.writeMs, endWriting);
    broadcast();
  }

  function endWriting() {
    if (phase !== "writing") return;
    clearTimeout(timer);
    if (!answers) {
      waiting = true;
      return broadcast();
    }
    waiting = false;
    const fakes = players().filter((seat) => seat.answer).map((seat) => ({ player: seat.id, text: seat.answer! }));
    revealed = buildOptions(answers.answer, fakes, answers.decoys);
    phase = "voting";
    schedule(timing.voteMs, endVoting);
    broadcast();
  }

  function endVoting() {
    if (phase !== "voting" || !revealed) return;
    clearTimeout(timer);
    for (const seat of seats.values()) {
      const option = revealed.find((candidate) => candidate.id === seat.vote);
      option?.voters.push(seat.id);
    }
    gains = scoreRound(revealed);
    for (const [player, gain] of Object.entries(gains)) {
      const seat = seats.get(player);
      if (seat) seat.score += gain;
    }
    phase = "reveal";
    schedule(timing.revealMs, nextRound);
    broadcast();
  }

  function allDone(check: (seat: Seat) => boolean) {
    const active = connected();
    return active.length > 0 && active.every(check);
  }

  function close() {
    clearTimeout(timer);
    clearTimeout(emptySince);
    abort.abort();
    for (const seat of seats.values()) seat.send?.({ type: "closed", message: "" });
    seats.clear();
    onClose();
  }

  function checkEmpty() {
    clearTimeout(emptySince);
    if (seats.size === 0) return close();
    if (connected().length === 0) emptySince = setTimeout(close, 60_000);
  }

  return {
    code,
    get phase() { return phase; },
    get host() { return seats.get(hostId)?.name ?? ""; },
    get size() { return seats.size; },
    get pending() { return pending; },

    join(name: string, send: Send) {
      if (seats.size >= maxPlayers) return { error: "Dieser Raum ist voll." };
      const seat: Seat = { id: id(), name, token: id() + id(), score: 0, send };
      seats.set(seat.id, seat);
      if (!hostId) hostId = seat.id;
      clearTimeout(emptySince);
      send({ type: "seat", code, token: seat.token });
      broadcast();
      onChange();
      return { player: seat.id };
    },

    resume(token: string, send: Send) {
      const seat = players().find((candidate) => candidate.token === token);
      if (!seat) return;
      seat.send = send;
      clearTimeout(emptySince);
      broadcast();
      return seat.id;
    },

    disconnect(player: string, send: Send) {
      const seat = seats.get(player);
      if (seat?.send !== send) return;
      seat.send = undefined;
      checkEmpty();
      // Nobody waits on a player who is gone.
      if (phase === "writing" && allDone((other) => !!other.answer)) endWriting();
      else if (phase === "voting" && allDone((other) => !!other.vote)) endVoting();
      else broadcast();
    },

    leave(player: string) {
      const seat = seats.get(player);
      if (!seat) return;
      seats.delete(player);
      seat.send?.({ type: "closed", message: "" });
      if (hostId === player) hostId = players()[0]?.id ?? "";
      onChange();
      checkEmpty();
      if (!seats.size) return;
      if (phase === "writing" && allDone((other) => !!other.answer)) endWriting();
      else if (phase === "voting" && allDone((other) => !!other.vote)) endVoting();
      else broadcast();
    },

    handle(player: string, command: { type: string; text?: unknown; option?: unknown }): string | undefined {
      const seat = seats.get(player);
      if (!seat) return;
      switch (command.type) {
        case "start":
          if (player !== hostId) return "Nur der Host kann starten.";
          if (phase !== "lobby" && phase !== "final") return;
          for (const other of seats.values()) other.score = 0;
          round = 0;
          onChange();
          nextRound();
          return;
        case "next":
          if (player !== hostId) return "Nur der Host kann weiterschalten.";
          if (phase === "reveal") nextRound();
          return;
        case "answer": {
          if (phase !== "writing" || waiting) return "Die Schreibphase ist vorbei.";
          const text = typeof command.text === "string" ? command.text.trim() : "";
          if (!normalizeAnswer(text)) return "Bitte eine Antwort eingeben.";
          if (countWords(text) > maxWords) return `Höchstens ${maxWords} Wörter.`;
          if (answers && tooClose(text, answers.answer)) return "Zu nah an der echten Antwort. Schreib etwas anderes!";
          seat.answer = text;
          if (allDone((other) => !!other.answer)) endWriting();
          else broadcast();
          return;
        }
        case "vote": {
          if (phase !== "voting" || !revealed) return "Die Abstimmung ist vorbei.";
          const option = revealed.find((candidate) => candidate.id === command.option);
          if (!option) return "Diese Antwort gibt es nicht.";
          if (option.authors.includes(player)) return "Für die eigene Antwort kann man nicht stimmen.";
          seat.vote = option.id;
          if (allDone((other) => !!other.vote)) endVoting();
          else broadcast();
          return;
        }
      }
    },

    close,
  };
}

export type BluffRoom = ReturnType<typeof createBluffRoom>;
