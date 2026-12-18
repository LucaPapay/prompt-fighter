import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ChatMessage = {
  id: string;
  /** Omit for a system line. */
  sender?: string;
  text: string;
  /** Team, Party, Whisper … */
  channel?: string;
};

/** Newest message last. The view stays pinned to the bottom while scrolled there. */
export function ChatLog({
  messages,
  player,
  className,
  ...props
}: ComponentProps<"div"> & {
  messages: ChatMessage[];
  /** The local player's name, highlighted as sender. */
  player?: string;
}) {
  return (
    // column-reverse keeps the scroll anchored to the newest message without JavaScript.
    <div
      role="log"
      aria-label="Chat"
      tabIndex={0}
      className={cn(
        "flex max-h-48 w-80 max-w-full flex-col-reverse overflow-y-auto rounded-[var(--crit-radius,var(--radius-sm))] border-[length:var(--crit-border,1px)] shadow-[var(--crit-shadow,0_0_#0000)] border-border bg-card/90 p-2 text-sm text-card-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    >
      <div className="grid grid-cols-1 gap-0.5">
        {messages.map(({ id, sender, text, channel }) =>
          sender === undefined ? (
            <p key={id} className="text-xs text-muted-foreground italic">
              {text}
            </p>
          ) : (
            <p key={id} className="break-words">
              {channel && (
                <span className="mr-1 font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] text-[0.6875rem] font-semibold tracking-widest text-primary uppercase">
                  [{channel}]
                </span>
              )}
              <span
                className={cn(
                  "font-[family-name:var(--crit-font,var(--font-mono))] [font-style:var(--crit-italic,normal)] font-semibold",
                  sender === player ? "text-primary" : "text-muted-foreground",
                )}
              >
                {sender}:
              </span>{" "}
              {text}
            </p>
          ),
        )}
      </div>
    </div>
  );
}
