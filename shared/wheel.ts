const challenges = {
  "Kurz & knapp": "Der kürzeste Prompt gewinnt. Leerzeichen zählen mit.",
  Punktlandung: "Wer näher an 20 Wörtern liegt, gewinnt.",
  Blitzrunde: "Die erste gültige Abgabe gewinnt.",
  "Wenig E": "Der Prompt mit den wenigsten „e“ und „E“ gewinnt.",
  Wortschlange: "Der letzte Buchstabe startet das nächste Wort. Die längste Kette ohne Wiederholung gewinnt.",
  Zungenbrecher: "Möglichst viele verschiedene Wörter mit demselben Anfangsbuchstaben direkt hintereinander.",
  Worttreppe: "Jedes Wort ist genau einen Buchstaben länger als das vorige. Die längste Treppe gewinnt.",
  Kurzschluss: "Abwechselnd kurze (1–3) und lange Wörter (ab 7 Buchstaben). Die längste Folge ohne Wiederholung gewinnt.",
  Geheimcode: "Die Anfangsbuchstaben aufeinanderfolgender Wörter sollen CHAOS ergeben. Wer kommt am weitesten?",
  Doppelagent: "Möglichst viele verschiedene Wörter mit Doppelbuchstaben wie „Knall“ oder „Wippe“.",
  "Emoji-Sandwich": "Möglichst viele verschiedene Wörter direkt zwischen zwei Emojis, etwa 🥪Menü🥪.",
  "Echo-Kammer": "Möglichst viele verschiedene Wörter mit denselben zwei Endbuchstaben direkt hintereinander.",
};

const effects = {
  Tabu: "Diese Begriffe sind auch als Wortteil verboten",
  Gedächtnisverlust: "Fünf Sekunden nach dem ersten Zeichen verschwimmt der eigene Prompt.",
  "Kein Zurück": "Nur weiterschreiben. Löschen und Ersetzen sind gesperrt.",
  Betrunken: "Drei Buchstabenpaare auf der Tastatur sind für beide vertauscht. Einfügen ist gesperrt.",
};

const tabooWords: Record<string, string[]> = {
  cookies: ["Cookie", "Keks", "Banner"],
  "marble-run": ["Murmel", "Kugel", "Bahn"],
  volume: ["Lautstärke", "Ton", "Regler"],
  wifi: ["WLAN", "Passwort", "WiFi"],
  phone: ["Telefon", "Nummer", "Ziffer"],
  shop: ["Shop", "Kauf", "Produkt"],
  dating: ["Dating", "Match", "Liebe"],
  unsubscribe: ["Abo", "Kündig", "Vertrag"],
  premium: ["Premium", "Abo", "VIP"],
  captcha: ["Captcha", "Mensch", "Roboter"],
  night: ["Dark", "Hell", "Dunkel"],
  download: ["Download", "Lade", "Prozent"],
  desktop: ["Desktop", "Datei", "Ordner"],
  pizza: ["Pizza", "Belag", "Teig"],
  signature: ["Unterschrift", "Signatur", "Vertrag"],
};

export type Sector = keyof typeof challenges | keyof typeof effects;
export const sectors = Object.keys({ ...challenges, ...effects }) as Sector[];

export function isEffect(rule: Sector): rule is keyof typeof effects {
  return Object.hasOwn(effects, rule);
}

export function ruleText(rule: Sector, taskId: string) {
  if (!isEffect(rule)) return challenges[rule];
  if (rule === "Tabu") return effects.Tabu + " · " + tabooWords[taskId].join(", ");
  return effects[rule];
}

export function forbiddenWord(taskId: string, text: string) {
  const lower = text.normalize("NFC").toLowerCase();
  return tabooWords[taskId].find((word) => lower.includes(word.toLowerCase()));
}

export type Wheel = { opensAt: number; rule: Sector };

export const spinMs = 3000;
export const resultMs = 1500;
export const maxPromptLength = 2000;

export function wordCount(text: string) {
  return text.match(/\S+/g)?.length ?? 0;
}

// A repeated word starts a new window just after its previous occurrence.
function longestChain(words: string[], connects: (left: string, right: string) => boolean) {
  const seen = new Map<string, number>();
  let start = 0;
  let best = 0;
  for (const [i, word] of words.entries()) {
    if (i && !connects(words[i - 1], word)) start = i;
    start = Math.max(start, (seen.get(word) ?? -1) + 1);
    seen.set(word, i);
    best = Math.max(best, i - start + 1);
  }
  return best;
}

// The composer and the server use the same calculation. Higher scores win.
export function challengeScore(rule: keyof typeof challenges, text: string) {
  const prompt = text.trim().normalize("NFC");
  switch (rule) {
    case "Blitzrunde": return { score: 0, label: "" };
    case "Kurz & knapp": {
      const length = [...prompt].length;
      return { score: -length, label: length + " Zeichen" };
    }
    case "Punktlandung": {
      const count = wordCount(prompt);
      return { score: -Math.abs(count - 20), label: count + " / 20 Wörter" };
    }
    case "Wenig E": {
      const count = prompt.match(/[eE]/g)?.length ?? 0;
      return { score: -count, label: count + " × E/e" };
    }
  }

  const lower = prompt.toLowerCase();
  const words = lower.match(/\p{L}+/gu) ?? [];
  const chain = (connects: (left: string, right: string) => boolean) => {
    const score = longestChain(words, connects);
    return { score, label: "Längste Folge · " + score };
  };
  switch (rule) {
    case "Wortschlange": return chain((a, b) => a.at(-1) === b[0]);
    case "Zungenbrecher": return chain((a, b) => a[0] === b[0]);
    case "Worttreppe": return chain((a, b) => b.length === a.length + 1);
    case "Kurzschluss": return chain((a, b) => Math.min(a.length, b.length) <= 3 && Math.max(a.length, b.length) >= 7);
    case "Echo-Kammer": return chain((a, b) => a.length >= 2 && a.slice(-2) === b.slice(-2));
    case "Geheimcode": {
      const initials = words.map((word) => word[0]).join("");
      const target = "chaos";
      let score = target.length;
      while (score && !initials.includes(target.slice(0, score))) score--;
      return { score, label: target.slice(0, score).toUpperCase().padEnd(target.length, "·") + " · " + score + "/5" };
    }
    case "Doppelagent": {
      const score = new Set(words.filter((word) => /(.)\1/u.test(word))).size;
      return { score, label: "Treffer · " + score };
    }
    case "Emoji-Sandwich": {
      const matches = lower.matchAll(/\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(\p{L}+)(?=\p{Extended_Pictographic})/gu);
      const score = new Set(Array.from(matches, (match) => match[1])).size;
      return { score, label: "Sandwiches · " + score };
    }
  }
}
