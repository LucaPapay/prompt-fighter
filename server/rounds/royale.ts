import type { RoyaleRule } from "../../shared/royale.ts";
import { challengeScore } from "../../shared/wheel.ts";

type Submission = { id: number; prompt: string };
type Adjustment = { bonus: number; detail: string };

/** Submissions are in server receipt order. Equal distances and lengths favor the first. */
export function challengePoints(rule: RoyaleRule, submissions: Submission[]) {
  const points = new Map<number, Adjustment>();
  if (!submissions.length) return points;
  if (rule === "Blitzrunde" || rule === "Schlusslicht") {
    const first = rule === "Blitzrunde";
    const submission = first ? submissions[0] : submissions.at(-1)!;
    points.set(submission.id, { bonus: first ? 2 : -2, detail: first ? "Erste Abgabe" : "Letzte Abgabe" });
  } else if (rule === "Kurz & knapp" || rule === "Punktlandung") {
    const ranked = submissions.map(({ id, prompt }) => ({ id, ...challengeScore(rule, prompt) }));
    const best = ranked.reduce((a, b) => a.score >= b.score ? a : b);
    points.set(best.id, { bonus: 2, detail: best.label });
  } else if (rule === "Verbotener Buchstabe") {
    for (const { id, prompt } of submissions) {
      if (/e/i.test(prompt.normalize("NFC"))) points.set(id, { bonus: -1, detail: "E im Prompt" });
    }
  } else {
    // Each word counts only once per author, including for the popularity bonus.
    const counts = new Map<string, number>();
    const sets = submissions.map(({ id, prompt }) => {
      const words = new Set(prompt.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu));
      for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
      return { id, words };
    });
    const unique = rule === "Einzigartig";
    const threshold = unique ? 2 : Math.max(2, ...counts.values());
    for (const { id, words } of sets) {
      const match = [...words].find((word) => counts.get(word)! >= threshold);
      if (match) points.set(id, { bonus: unique ? -1 : 1, detail: "„" + match + "“" });
    }
  }
  return points;
}

export function votesPerPlayer(players: number, builds: number) {
  // Always leave a choice when there are at least three eligible builds.
  const limit = players >= 6 ? 3 : players >= 4 ? 2 : 1;
  return Math.min(limit, Math.max(1, builds - 2));
}
