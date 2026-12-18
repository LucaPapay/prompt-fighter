import type { Item, ItemUse, Round, Side, Turn } from "./game.ts";

export function opposite(side: Side): Side {
  return side === "A" ? "B" : "A";
}

export function target(use: ItemUse): Side {
  return use.item === "Zeitpolster" || use.item === "Power-up" ? use.by : opposite(use.by);
}

export function deadlineFor(turn: Turn, side: Side): number {
  return turn.uses.findLast((use) => use.deadline !== undefined && target(use) === side)?.deadline
    ?? turn.entries[side].mineDeadline ?? turn.deadline;
}

export function affected(turn: Turn, side: Side, item: Item) {
  return turn.uses.some((use) => use.item === item && target(use) === side);
}

export function itemBlocked(round: Round, by: Side, item: Item, submitted: Record<Side, boolean>, now: number) {
  const turn = round.turns.at(-1)!;
  const other = opposite(by);
  if (turn.revealed || now >= deadlineFor(turn, by)) return "Die eigene Zeit ist abgelaufen.";
  if (item === "Power-up") return affected(turn, by, item) ? "Für den nächsten Zug ist bereits ein Power-up vorgemerkt." : undefined;
  if (item === "Zeitpolster") return submitted[by] ? "Der eigene Prompt ist bereits abgegeben." : undefined;
  if (!submitted[other] && now >= deadlineFor(turn, other)) return "Die Zeit der Gegenseite ist abgelaufen.";
  if (item === "Zeitdruck" && submitted[other]) return "Die Gegenseite hat bereits abgegeben.";
  if (item === "Spion" && affected(turn, other, item)) return "Spion ist bereits aktiv.";
  if (item === "Zurückspulen") {
    if (turn.number !== 3 || !round.turns[0].entries[other].html || !round.turns[1].entries[other].html) {
      return "Nur in Zug 3 mit zwei fertigen Versionen der Gegenseite möglich.";
    }
    if (affected(turn, other, item)) return "Die Gegenseite wurde bereits zurückgespult.";
  }
}

export function validSabotage(text: string) {
  return text.trim().length > 0 && text.length <= 200 && text.trim().split(/\s+/).length <= 10;
}
