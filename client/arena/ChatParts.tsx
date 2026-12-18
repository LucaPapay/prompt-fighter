import { ArrowDown, Lock, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Three pulsing dots, like a messenger typing indicator. */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex gap-1", className)}>
      {[0, 200, 400].map((delay) => (
        <span key={delay} className="size-1.5 animate-pulse rounded-full bg-current" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/** Centered pill between turns, like a date divider in a messenger. */
export function ChatDivider({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-fit items-center gap-1 rounded-full border bg-card px-3 py-0.5 text-xs">{children}</div>;
}

/** Own chat before the first prompt: an invitation pointing at the prompt box. */
export function OwnEmptyChat() {
  return (
    <div className="m-auto grid max-w-sm justify-items-center gap-2 py-6 text-center">
      <PenLine className="size-7" />
      <p className="font-medium">Dein Agent wartet auf Anweisungen</p>
      <p className="text-sm text-muted-foreground">Er kennt die Aufgabe nicht. Beschreib unten, was er bauen soll.</p>
      <div className="flex flex-wrap justify-center gap-1.5">
        <Badge variant="secondary">Was soll man sehen?</Badge>
        <Badge variant="secondary">Was passiert beim Klick?</Badge>
        <Badge variant="secondary">Welcher Stil?</Badge>
      </div>
      <ArrowDown className="size-5 animate-bounce" />
    </div>
  );
}

/** Opponent chat before anything is revealed: show that they are at work, not a wall of text. */
export function OpponentEmptyChat({ name }: { name: string }) {
  return (
    <div className="m-auto grid w-full gap-3 py-6">
      <div className="w-fit rounded-2xl rounded-bl-sm bg-card px-3 py-2 text-sm text-muted-foreground shadow-sm">
        <TypingDots className="mr-2" />{name} überlegt …
      </div>
      <ChatDivider><Lock className="size-3" />Aufgedeckt, wenn beide abgegeben haben</ChatDivider>
    </div>
  );
}

/** Preview before the first build: a sketched page instead of a blank white frame. */
export function EmptyPreview({ own, name }: { own: boolean; name: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-card p-4 text-center [background-image:linear-gradient(color-mix(in_oklch,var(--foreground)_6%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklch,var(--foreground)_6%,transparent)_1px,transparent_1px)] [background-size:22px_22px]">
      <div className="grid justify-items-center gap-2">
        <div aria-hidden="true" className="grid w-52 gap-1.5 rounded-lg border-2 border-dashed border-muted-foreground/60 bg-card/70 p-3">
          <span className="h-2.5 w-3/5 rounded-full bg-muted" />
          <span className="h-2.5 rounded-full bg-muted" />
          <span className="h-2.5 w-4/5 rounded-full bg-muted" />
          <span className="mt-1 h-8 rounded-md bg-muted" />
        </div>
        <p className="mt-2 font-medium">Noch nichts gebaut</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          {own ? "Nach deinem ersten Prompt erscheint hier deine Seite." : `Die Seite von ${name} erscheint hier, sobald die Prompts aufgedeckt sind.`}
        </p>
      </div>
    </div>
  );
}
