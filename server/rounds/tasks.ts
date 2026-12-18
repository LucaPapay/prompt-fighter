import type { Task } from "../../shared/game.ts";

const tasks: Task[] = [
  {
    id: "luxury-toaster",
    title: "Luxus-Toaster",
    description: "Eine Landingpage, die 10.000 € für einen Toaster plausibel macht. Beim Scrollen wird eine Scheibe Brot perfekt goldbraun.",
  },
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
];

export const tasksById: ReadonlyMap<string, Task> = new Map(tasks.map((task) => [task.id, task]));
