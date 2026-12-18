import type { Task } from "../../shared/game.ts";

const tasks: Task[] = [
  {
    id: "cookies",
    title: "Worst UI · Alle ablehnen",
    description: "Ein Cookie-Banner backt laufend neue Kekse, die den Ablehnen-Knopf verschütten. Wer sich durchfrisst, kann alle Cookies ablehnen. Dann bleibt nur ein Krümel übrig.",
  },
  {
    id: "marble-run",
    title: "Murmelbahn mit Klospülung",
    description: "Auf einer fertigen Bahn rollen ab dem Laden ohne Klick immer neue Murmeln durch Rampen und Trichter ins Klo. Jeder Treffer löst die Spülung aus. Eine Weiche lenkt die nächste Murmel ins Waschbecken.",
  },
  {
    id: "volume",
    title: "Worst UI · Lautstärke",
    description: "Die Lautstärke lässt sich nur über einen brüllenden Opernsänger regeln. Je lauter, desto dramatischer sein Gesicht. Genau 37 % müssen einstellbar sein. Bei 100 % zerspringt ein Glas.",
  },
  {
    id: "wifi",
    title: "Worst UI · WLAN-Passwort",
    description: "Nach jedem Tastendruck flüchten die Bildschirmtasten auf neue Plätze. Das Passwort „Kaffee42!“ muss eingebbar bleiben. Bei Erfolg fallen alle Tasten vor Erschöpfung um.",
  },
  {
    id: "claw",
    title: "Worst UI · Telefonnummer aus dem Greifautomaten",
    description: "In einem laufenden Greifautomaten kullern Ziffern herum. Jede gefangene Ziffer landet im Telefonfeld. Ziel ist 0800. Bei Erfolg hebt der Automat selbst ab und ruft um Hilfe.",
  },
  {
    id: "vienna-air",
    title: "Wiener Luft in Dosen",
    description: "Ein Automat verkauft Luft vom Würstelstand, aus der U6 und aus Schönbrunn. Beim Öffnen jeder Dose verwandelt sich die ganze Seite für ein paar Sekunden passend zum Geruch.",
  },
  {
    id: "sock",
    title: "Sockensuche mit Schleudergang",
    description: "Per Wischgeste sucht eine einsame Socke nach der großen Liebe. Bei einem Match tanzt das Paar in der Waschmaschine. Nach dem Schleudern fehlt wieder genau eine Socke und die Suche beginnt von vorn.",
  },
  {
    id: "unsubscribe",
    title: "Worst UI · Das Abo klammert",
    description: "Bei jedem Kündigungsversuch bietet das Abo etwas Verzweifelteres an. Spätestens beim dritten Versuch klappt die Kündigung. Dann packt das Abo seine Sachen und zieht aus dem Bildschirm aus.",
  },
  {
    id: "stone",
    title: "Stein im Premium-Abo",
    description: "Ein Shop zeigt denselben reglosen Stein in drei Tarifen. Jedes Upgrade macht die Inszenierung absurder. Beim Downgrade holt ein kleines Umzugsteam den Luxus wieder ab. Der Stein bleibt.",
  },
  {
    id: "pigeon",
    title: "Worst UI · Ich bin keine Taube",
    description: "Ein Schwarm Tauben belagert sofort den CAPTCHA-Knopf „Ich bin keine Taube“. Erst wer die Vögel mit einer Portion Pommes weglockt, kann den Knopf drücken.",
  },
  {
    id: "night",
    title: "Worst UI · Dark Mode mit Motten",
    description: "Im Dark Mode ist nur ein Lichtkegel um den Mauszeiger sichtbar. Sofort sammeln sich Motten darin und verdecken den Schalter. Durch Abschütteln muss der Weg zurück ins Helle gelingen.",
  },
  {
    id: "hamster",
    title: "Download mit Betriebsrat",
    description: "Ein Hamster im Laufrad treibt sofort den Ladebalken an. Bei 99 % streikt er mit einem Schild. Von drei Angeboten bringt ihn nur eines zurück ins Rad und den Download auf 100 %.",
  },
  {
    id: "desktop",
    title: "Schreibtisch mit Schlagseite",
    description: "Der Desktop kippt von selbst. Dateien schlittern Richtung Papierkorb. Durch Gegensteuern lässt sich „Steuererklärung.pdf“ retten. Verschluckte Dateien rülpst der Papierkorb wieder aus.",
  },
  {
    id: "pizza",
    title: "Pizza mit Fliehkraft",
    description: "Eine belegte Pizza dreht sich sofort auf einem Plattenteller. Mit steigender Drehzahl fliegen die Beläge einzeln davon und kleben am Bildschirmrand. Bei Rückwärtslauf kommen sie zurück.",
  },
  {
    id: "signature",
    title: "Worst UI · Unterschrift auf hoher See",
    description: "Ein Vertrag schaukelt sofort im Wellengang. Die Unterschrift muss mit der Maus ins wackelnde Feld. Jeder Strich daneben wird zum Fisch und schwimmt davon. Bei Erfolg stempelt ein Krake den Vertrag.",
  },
];

export const tasksById: ReadonlyMap<string, Task> = new Map(tasks.map((task) => [task.id, task]));
