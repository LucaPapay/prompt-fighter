export const sectors = ["Kurz & knapp", "Punktlandung", "Blitzrunde", "Wenig E"] as const;
export type Sector = typeof sectors[number];
export type Wheel = { opensAt: number; rule: Sector };

export const spinMs = 3000;
export const resultMs = 1500;
export const maxPromptLength = 2000;

export const rules: Record<Sector, string> = {
  "Kurz & knapp": "Der kürzeste Prompt gewinnt. Leerzeichen zählen mit.",
  Punktlandung: "Wer näher an 20 Wörtern liegt, gewinnt.",
  Blitzrunde: "Die erste gültige Abgabe gewinnt.",
  "Wenig E": "Der Prompt mit den wenigsten „e“ und „E“ gewinnt.",
};

export function wordCount(text: string) {
  return text.match(/\S+/g)?.length ?? 0;
}

export function eCount(text: string) {
  return text.match(/[eE]/g)?.length ?? 0;
}
