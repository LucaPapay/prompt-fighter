import type { Task } from "../../shared/game.ts";

const tasks: Task[] = [
  {
    id: "cookies",
    title: "Worst UI · Cookie-Banner",
    description: "Gestalten Sie den nervigsten Cookie-Banner der Welt.",
  },
  {
    id: "marble-run",
    title: "Murmelbahn",
    description: "Bauen Sie die absurdeste Murmelbahn der Welt. Sie soll von selbst starten und endlos laufen.",
  },
  {
    id: "volume",
    title: "Worst UI · Lautstärke",
    description: "Machen Sie es so umständlich wie möglich, die Lautstärke auf 37 % zu stellen.",
  },
  {
    id: "wifi",
    title: "Worst UI · WLAN-Passwort",
    description: "Erfinden Sie die nervigste Art, ein WLAN-Passwort einzugeben.",
  },
  {
    id: "phone",
    title: "Worst UI · Telefonnummer",
    description: "Wie kompliziert kann es sein, eine Telefonnummer einzugeben?",
  },
  {
    id: "shop",
    title: "Onlineshop",
    description: "Verkaufen Sie etwas, das garantiert niemand braucht.",
  },
  {
    id: "dating",
    title: "Dating-App",
    description: "Entwerfen Sie die absurdeste Dating-App der Welt.",
  },
  {
    id: "unsubscribe",
    title: "Worst UI · Abo kündigen",
    description: "Machen Sie die Kündigung eines Abos zur Geduldsprobe.",
  },
  {
    id: "premium",
    title: "Premium-Abo",
    description: "Machen Sie das sinnloseste Premium-Abo der Welt unwiderstehlich.",
  },
  {
    id: "captcha",
    title: "Worst UI · CAPTCHA",
    description: "Wie lässt sich möglichst umständlich beweisen, dass man ein Mensch ist?",
  },
  {
    id: "night",
    title: "Worst UI · Dark Mode",
    description: "Machen Sie den Wechsel zwischen Hell- und Dunkelmodus so mühsam wie möglich.",
  },
  {
    id: "download",
    title: "Download",
    description: "Gestalten Sie den dramatischsten Ladebalken der Welt. Er soll von selbst starten und 100 % erreichen.",
  },
  {
    id: "desktop",
    title: "Desktop",
    description: "Machen Sie das Aufräumen eines Desktops zum Chaos.",
  },
  {
    id: "pizza",
    title: "Pizza belegen",
    description: "Erfinden Sie die verrückteste Art, eine Pizza zu belegen.",
  },
  {
    id: "signature",
    title: "Worst UI · Unterschrift",
    description: "Machen Sie es so schwer wie möglich, einen Vertrag digital zu unterschreiben.",
  },
];

export const tasksById: ReadonlyMap<string, Task> = new Map(tasks.map((task) => [task.id, task]));
