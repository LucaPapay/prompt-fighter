import type { Side } from "./game.ts";

export const sectors = ["Kurz & knapp", "Zeitmine", "Punktlandung", "Blitzrunde", "Zeichenmine", "Ohne E"] as const;
export type Sector = typeof sectors[number];
type Mine = "Zeitmine" | "Zeichenmine";
export function isMine(rule: Sector): rule is Mine {
  return rule === "Zeitmine" || rule === "Zeichenmine";
}

export type Wheel = { opensAt: number } & (
  | { rule: Mine; target: Side }
  | { rule: Exclude<Sector, Mine>; target?: never }
);

export const spinMs = 3000;
export const resultMs = 1500;
const maxPromptLength = 2000;
const mineLimit = 100;

export const rules: Record<Sector, string> = {
  "Kurz & knapp": "Der kürzeste Prompt gewinnt. Leerzeichen zählen mit.",
  Punktlandung: "Wer näher an 20 Wörtern liegt, gewinnt.",
  Blitzrunde: "Die erste gültige Abgabe gewinnt.",
  "Ohne E": "Wer als einzige Seite ohne „e“ oder „E“ auskommt, gewinnt.",
  Zeitmine: "Für diesen Zug bleibt nur die halbe Eingabezeit.",
  Zeichenmine: `Nur ${mineLimit} Zeichen für diesen Zug.`,
};

export function wordCount(text: string) {
  return text.match(/\S+/g)?.length ?? 0;
}

export function promptLimit(wheel: Wheel | undefined, side: Side) {
  return wheel?.rule === "Zeichenmine" && wheel.target === side ? mineLimit : maxPromptLength;
}
