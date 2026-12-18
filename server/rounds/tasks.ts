import type { Task } from "../../shared/game.ts";

const tasks: Task[] = [
  {
    id: "elevator",
    title: "1.000 Stockwerke",
    description: "Ein Aufzug, in dem jedes Stockwerk mit höchstens drei Berührungen erreichbar ist. Kein Scrollen durch Etagenlisten.",
  },
  {
    id: "marble-run",
    title: "Murmelbahn",
    description: "Rampen und Trichter frei platzieren, eine Murmel loslassen und die Strecke nach jedem Versuch umbauen.",
  },
  {
    id: "volume",
    title: "Worst UI · Lautstärke",
    description: "Die schlimmste Lautstärkeregelung der Welt. 37 % müssen trotzdem exakt einstellbar sein.",
  },
  {
    id: "wifi",
    title: "Worst UI · WLAN-Passwort",
    description: "Die Tastatur sortiert sich nach jedem Anschlag neu. Das Passwort „Kaffee42!“ muss fehlerfrei eingebbar sein.",
  },
  {
    id: "tip",
    title: "Worst UI · Trinkgeld",
    description: "Eine Rechnung über 48 € auf genau 52 € aufrunden. Das Trinkgeld lässt sich nur mit einer virtuellen Ketchupflasche dosieren.",
  },
  {
    id: "vienna-air",
    title: "Luft aus Wien",
    description: "Ein Onlineshop für Wiener Luft in Dosen. Drei Bezirke, drei Geschmacksprofile und eine passende Weinempfehlung.",
  },
  {
    id: "sock",
    title: "Einzelne Socke",
    description: "Eine Partnerbörse für Socken, die in der Waschmaschine getrennt wurden. Muster, Größe und Waschtemperatur entscheiden über das Match.",
  },
  {
    id: "moon",
    title: "Zimmer mit Aussicht",
    description: "Eine Buchungsseite für das letzte freie Zimmer auf dem Mond. Der Preis hängt davon ab, wie viel Erde vom Bett aus sichtbar ist.",
  },
  {
    id: "stone",
    title: "Enterprise-Stein",
    description: "Eine Preisseite für einen gewöhnlichen Stein im Abo. Drei Tarife, ein Preisrechner und ein überzeugender Grund für das Upgrade.",
  },
  {
    id: "coffee",
    title: "Kaffee ohne Worte",
    description: "An einem Automaten lassen sich Getränk, Größe und Milch auswählen. Auf dem Display sind weder Text noch Zahlen erlaubt.",
  },
  {
    id: "cinema",
    title: "Kino für sechs",
    description: "Sechs Freunde wollen zusammensitzen. Ein Klick zeigt die beste freie Gruppe und bei Bedarf die nächste Alternative in zwei Reihen.",
  },
  {
    id: "domino",
    title: "Domino-Editor",
    description: "Mit der Maus eine Spur aus Dominosteinen zeichnen und den ersten Stein anstoßen. Zu große Lücken stoppen die Kettenreaktion.",
  },
  {
    id: "memory",
    title: "Memory",
    description: "Acht Kartenpaare mischen, Treffer offen lassen und die Versuche zählen.",
  },
  {
    id: "pizza",
    title: "Pizza-Konfigurator",
    description: "Beläge per Klick auf der Pizza anzeigen. Beim Hinzufügen und Entfernen ändert sich der Gesamtpreis.",
  },
  {
    id: "pixels",
    title: "Pixelstudio",
    description: "Auf einem 16 × 16-Raster zeichnen, radieren und das Bild als PNG speichern.",
  },
];

export const tasksById: ReadonlyMap<string, Task> = new Map(tasks.map((task) => [task.id, task]));
