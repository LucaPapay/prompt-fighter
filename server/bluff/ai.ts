import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { maxWords } from "../../shared/bluff.ts";
import type { BluffPrompt, Persona } from "./content.ts";

const schema = z.object({
  answer: z.string().trim().min(1),
  decoys: z.array(z.string().trim().min(1)).length(2),
});

export type Answers = z.infer<typeof schema>;

/** The real answer plus two plausible fakes, all short enough to pass as player answers. */
export async function generateAnswers(model: LanguageModel | undefined, prompt: BluffPrompt, persona: Persona | undefined, signal: AbortSignal): Promise<Answers> {
  if (!model) return { answer: prompt.fallback, decoys: [...prompt.decoys] };
  const voice = persona ? `Du antwortest als ${persona.name}: ${persona.style}.` : "Du antwortest als hilfreicher KI-Assistent.";
  const { output } = await generateText({
    model,
    system: [
      voice,
      `Antworte auf Deutsch in höchstens ${maxWords} Wörtern, ein Satz, ohne Einleitung, ohne Anführungszeichen, ohne Emojis.`,
      "Gib zusätzlich zwei andere plausible Antworten im gleichen Stil, die sich deutlich von deiner Antwort unterscheiden.",
    ].join("\n"),
    prompt: prompt.text,
    output: Output.object({ schema }),
    abortSignal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    maxRetries: 1,
    providerOptions: { openai: { store: false } },
  });
  return output;
}
