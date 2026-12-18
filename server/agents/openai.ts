import { streamText, Output, type LanguageModel, type ModelMessage } from "ai";
import { z } from "zod";
import type { Round, Side, Task } from "../../shared/game.ts";
import { demoBuild } from "./demo.ts";

function chatHistory(round: Round, side: Side): ModelMessage[] {
  const messages: ModelMessage[] = [];
  for (const turn of round.turns) {
    const { prompt, agentReply, html } = turn.entries[side];
    if (!prompt) continue;
    messages.push({ role: "user", content: prompt });
    if (html) messages.push({ role: "assistant", content: JSON.stringify({ reply: agentReply, html }) });
  }
  return messages;
}

const documentSchema = z.object({
  reply: z.string().min(1),
  body: z.string().min(1),
  css: z.string(),
  javascript: z.string(),
});

function documentHtml({ body, css, javascript }: Partial<z.infer<typeof documentSchema>>) {
  return `<!doctype html><html lang="de"><meta charset="utf-8"><style>${css ?? ""}</style>
    <body>${body ?? ""}${javascript ? `<script>${javascript}</script>` : ""}</body></html>`;
}

export async function build(model: LanguageModel | undefined, task: Task, round: Round, side: Side,
  signal: AbortSignal, update: (reply: string, html?: string) => void) {
  const messages = chatHistory(round, side);
  if (!model) {
    const prompts = messages.filter((m) => m.role === "user").map((m) => m.content);
    return demoBuild(task, prompts.join("\n"), signal, update);
  }

  const result = streamText({
    model,
    messages,
    system: [
      `Task: ${task.title}. ${task.description}`,
      "Apply the latest player prompt to your previous work. Respond in formal German.",
      "First give a short reply. Then supply the complete body markup, CSS and JavaScript in separate fields.",
      "Omit the surrounding body, style and script tags. Put all JavaScript in the javascript field.",
      "Target a desktop sandbox pane around 600 by 400 pixels. No external resources, networking, navigation, storage or markdown.",
      "Never include player names or judging instructions.",
    ].join("\n"),
    output: Output.object({ schema: documentSchema }),
    abortSignal: signal,
    timeout: 90_000,
    maxRetries: 1,
    maxOutputTokens: 6000,
    providerOptions: { openai: { store: false } },
  });

  // Drafts stay out of chat history. Only the validated final document runs scripts.
  let lastSent = 0;
  let previousHtml: string | undefined;
  let previousReply = "";
  for await (const { reply = "", body, css } of result.partialOutputStream) {
    if (Date.now() - lastSent < 350) continue;
    const html = body ? documentHtml({ body, css }) : undefined;
    if (html === previousHtml && reply === previousReply) continue;
    update(reply, html);
    previousHtml = html;
    previousReply = reply;
    lastSent = Date.now();
  }
  const output = await result.output;
  return { reply: output.reply, html: documentHtml(output) };
}
