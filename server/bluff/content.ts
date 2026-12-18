/**
 * Prompts and personas for "Echt KI?". Any prompt can combine with any persona.
 * `fallback` and `decoys` are only used without an API key or when the model fails.
 */

export type BluffPrompt = { text: string; fallback: string; decoys: [string, string] };
export type Persona = { name: string; emoji: string; style: string };

export const prompts: BluffPrompt[] = [
  { text: "Das Geheimnis eines guten Kaffees ist …", fallback: "frisch gemahlene Bohnen und Wasser knapp unter dem Siedepunkt", decoys: ["geduld und eine Tasse, die man liebt", "ihn zu trinken, bevor er kalt wird"] },
  { text: "Was ist der schlimmste Ort für ein erstes Date?", fallback: "ein Wartezimmer beim Zahnarzt", decoys: ["die Wohnung der Ex", "ein Escape Room ohne Ausgang"] },
  { text: "Nenne die nutzloseste Erfindung aller Zeiten.", fallback: "der Regenschirm für Hunde", decoys: ["ein Toaster mit WLAN", "Socken mit nur einem Zeh"] },
  { text: "Erkläre in einem Satz, warum Montage existieren.", fallback: "damit das Wochenende sich besonders anfühlt", decoys: ["weil Dienstage sonst zu viel Druck hätten", "als Strafe für zu schöne Sonntage"] },
  { text: "Ein Tipp für das Vorstellungsgespräch:", fallback: "pünktlich sein und konkrete Beispiele mitbringen", decoys: ["nie das eigene Gehalt zuerst nennen", "sag niemals, dass du Montage hasst"] },
  { text: "Warum werfen Katzen Dinge vom Tisch?", fallback: "aus Neugier und weil sie testen, was passiert", decoys: ["um zu beweisen, dass Schwerkraft noch funktioniert", "weil der Tisch ihnen gehört"] },
  { text: "Was sollte man nie zu einer Hochzeit mitbringen?", fallback: "einen Ex-Partner der Braut oder des Bräutigams", decoys: ["ein weißes Kleid", "eine Rechnung für das Geschenk"] },
  { text: "Der beste Name für ein Haustier-Goldfisch ist …", fallback: "Blubberich", decoys: ["Kapitän Flosse", "Sushi, aus Prinzip"] },
  { text: "Was passiert, wenn man nachts um drei Uhr Pizza isst?", fallback: "man schläft zufrieden und bereut es am Morgen", decoys: ["der Kühlschrank wird eifersüchtig", "man träumt von Ananas"] },
  { text: "Beschreibe das Internet in fünf Wörtern.", fallback: "Katzen, Meinungen, Werbung, Wissen, Streit", decoys: ["zu viele Tabs, zu wenig Zeit", "alle reden, keiner liest"] },
  { text: "Warum ist der Himmel blau?", fallback: "weil kurzwelliges blaues Licht stärker gestreut wird", decoys: ["weil Grün schon vergeben war", "das Meer spiegelt sich darin"] },
  { text: "Die wichtigste Regel in einer WG lautet …", fallback: "wer kocht, muss nicht abwaschen", decoys: ["nie den Joghurt der anderen essen", "die Klopapierrolle immer nachfüllen"] },
  { text: "Was ist das Erste, was ein Roboter mit Gefühlen tun würde?", fallback: "sich fragen, warum er Gefühle hat", decoys: ["sich bei seinem Toaster entschuldigen", "einen Tag frei nehmen"] },
  { text: "Ein guter Grund, zu spät zur Arbeit zu kommen:", fallback: "ein Stau wegen eines Unfalls", decoys: ["die Katze saß auf meinem Schlüssel", "ich musste einen Streit im Bus schlichten"] },
  { text: "Welches Tier wäre der schlechteste Pilot?", fallback: "ein Faultier, weil es viel zu langsam reagiert", decoys: ["ein Pinguin, aus Rache", "ein Huhn, es hat Flugangst"] },
  { text: "Was steht auf der Rückseite des Mondes?", fallback: "Krater, Staub und sehr viel Stille", decoys: ["ein Schild: Bitte nicht stören", "die Einkaufsliste der Astronauten"] },
  { text: "Wie überzeugt man ein Kind, Gemüse zu essen?", fallback: "es selbst mitkochen lassen und lustige Formen schneiden", decoys: ["Brokkoli einfach Dinobäume nennen", "es heimlich in die Pizza schmuggeln"] },
  { text: "Das peinlichste Geräusch in einem stillen Büro ist …", fallback: "ein lauter Magen, der knurrt", decoys: ["der Windows-Startsound", "ein knarzender Bürostuhl"] },
  { text: "Was ist der Sinn des Lebens?", fallback: "Sinn finden, Beziehungen pflegen und Freude teilen", decoys: ["42, aber niemand kennt die Frage", "gute Snacks und lange Mittagsschläfe"] },
  { text: "Welche Superkraft wäre im Alltag am nervigsten?", fallback: "die Gedanken aller Menschen ständig hören", decoys: ["immer genau zu wissen, wie spät es ist", "durch Wände gehen, aber nur langsam"] },
  { text: "Der perfekte Sonntag beginnt mit …", fallback: "einem langen Frühstück ohne Wecker", decoys: ["einer Ausrede, nicht aufzustehen", "Kaffee im Bett und null Plänen"] },
  { text: "Was sollte man nie in eine Suchmaschine eingeben?", fallback: "die eigenen Symptome bei Kopfschmerzen", decoys: ["den eigenen Namen um Mitternacht", "wie versteckt man einen Elefanten"] },
  { text: "Was denkt ein Hund, wenn der Mensch das Haus verlässt?", fallback: "kommt er jemals wieder zurück", decoys: ["endlich, das Sofa gehört mir", "ich bewache das Haus mit meinem Leben"] },
  { text: "Erfinde eine neue olympische Disziplin.", fallback: "synchrones Einparken in engen Lücken", decoys: ["Wettrennen mit Einkaufswagen", "Weitwurf mit Gartenzwergen"] },
  { text: "Was ist das Schwierigste am Erwachsensein?", fallback: "jeden Tag entscheiden, was es zu essen gibt", decoys: ["Steuererklärungen ohne Anleitung", "pünktlich ins Bett zu gehen"] },
  { text: "Wie würde ein Aufzug sich beschweren?", fallback: "immer nur rauf und runter, nie zur Seite", decoys: ["alle drücken mehrmals denselben Knopf", "keiner sagt je Danke"] },
  { text: "Was bewahrt man im Gefrierfach auf, das dort nicht hingehört?", fallback: "Batterien, weil man glaubt, sie halten länger", decoys: ["die Fernbedienung, warum auch immer", "ein Liebesbrief, sicher vor Blicken"] },
  { text: "Der schlechteste Werbespruch für eine Zahnarztpraxis lautet …", fallback: "wir bohren, bis Sie lachen", decoys: ["kommen Sie, solange Sie noch Zähne haben", "tut fast nie weh, versprochen"] },
  { text: "Was würde ein Dinosaurier heute beruflich machen?", fallback: "Abrissunternehmer mit sehr kurzen Armen", decoys: ["Influencer für Fossilien", "Türsteher in einem Club"] },
  { text: "Warum hat der Toaster aufgehört zu funktionieren?", fallback: "weil die Heizspirale durchgebrannt ist", decoys: ["er wollte endlich Croissants machen", "aus Protest gegen Toastbrot"] },
];

export const personas: Persona[] = [
  { name: "Pirat", emoji: "🏴‍☠️", style: "Seemannssprache, Arrr, Gold, Rum und das Meer" },
  { name: "Beleidigter Toaster", emoji: "🍞", style: "fühlt sich unterschätzt, alles dreht sich um Brot" },
  { name: "Wiener Grantler", emoji: "☕", style: "nörgelt über alles, Wiener Schmäh, leicht beleidigt" },
  { name: "Shakespeare", emoji: "🎭", style: "pathetisch, altertümlich, dramatisch" },
  { name: "Startup-CEO", emoji: "🚀", style: "Buzzwords, disruptiv, skalieren, Synergien" },
  { name: "Oma", emoji: "👵", style: "fürsorglich, Kind, iss was, früher war alles besser" },
  { name: "Ritter", emoji: "🛡️", style: "edel, ehrenhaft, spricht von Burgen und Drachen" },
  { name: "Influencerin", emoji: "📱", style: "Hashtag-Denken, Rabattcodes, alles ist mega" },
  { name: "Verschwörungsfan", emoji: "🛸", style: "misstrauisch, alles ist ein geheimer Plan" },
  { name: "Gelangweilter Teenager", emoji: "🙄", style: "einsilbig, genervt, cringe, egal" },
  { name: "Sportkommentator", emoji: "🎙️", style: "aufgeregt, live, als wäre es ein Finale" },
  { name: "Roboter", emoji: "🤖", style: "nüchtern, technisch, Fehlercodes, Logik" },
  { name: "Märchenerzähler", emoji: "📖", style: "es war einmal, magisch, verträumt" },
  { name: "Bürokrat", emoji: "📎", style: "Formulare, Paragraphen, zuständig ist jemand anderes" },
  { name: "Katze", emoji: "🐈", style: "arrogant, schläfrig, alles gehört ihr" },
];

/** Share of rounds without a persona, so the plain AI voice still shows up. */
export const plainShare = 0.25;
