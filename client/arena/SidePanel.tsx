import { useEffect, useRef } from "react";
import type { Player, Round, Side, Turn } from "../../shared/game";
import type { Draft } from "../../shared/messages";
import { currentDraft, isBuilding } from "../preview/preview";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

/** One player's column: live preview on top, chat history below. */
export function SidePanel({ side, me, player, round, turn, drafts, preview, submitted }: {
  side: Side;
  me: Side;
  player?: Player;
  round: Round;
  turn: Turn;
  drafts: Partial<Record<Side, Draft>>;
  preview?: string;
  submitted: boolean;
}) {
  const chat = useRef<HTMLDivElement>(null);
  const building = isBuilding(turn, side);
  const draft = currentDraft(turn, drafts, side);

  // Keep the newest message in view as turns and streamed replies arrive.
  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [turn, draft]);

  return (
    <Card className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 py-4">
      <CardHeader>
        <CardTitle>{side} · {player?.name} {me === side ? "(Sie)" : ""}</CardTitle>
        <CardAction>
          {round.verdict ? (
            <Badge variant={round.verdict.winnerSide === side ? "default" : "secondary"}>
              {round.verdict.winnerSide === side ? "Sieg" : "Niederlage"}
            </Badge>
          ) : building ? (
            <Badge>Live-Entwurf</Badge>
          ) : (
            <Badge variant="outline">{preview ? "Interaktive Vorschau" : "Noch keine Vorschau"}</Badge>
          )}
        </CardAction>
      </CardHeader>
      <div className="grid min-h-0 grid-rows-[auto_1fr_auto]">
        <Separator />
        <iframe className="h-full min-h-0 w-full" sandbox="allow-scripts" referrerPolicy="no-referrer"
          srcDoc={preview ?? ""} title={`Vorschau ${side}`} />
        <Separator />
      </div>
      <CardContent className="flex h-[21vh] flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label>Chat {side}</Label>
          {!turn.revealed && submitted && <Badge variant="secondary">Abgegeben</Badge>}
        </div>
        <div ref={chat} role="log" aria-label={`Chat ${side}`} className="min-h-0 flex-1 space-y-3 overflow-y-auto wrap-anywhere">
          {round.turns.map((past) => {
            const entry = past.entries[side];
            if (!past.revealed && !(side === me && entry.prompt)) return null;
            const isCurrent = past === turn && building;
            return (
              <div key={past.number} className="grid gap-1">
                <div className="whitespace-pre-wrap"><Badge variant="outline">Zug {past.number}</Badge> {entry.prompt ?? "Keine Abgabe"}</div>
                {(entry.agentReply || isCurrent) && (
                  <CardDescription>Agent {side} · {entry.agentReply || draft?.reply || "Agent arbeitet …"}</CardDescription>
                )}
              </div>
            );
          })}
          {!turn.revealed && turn.number === 1 && (side !== me || !turn.entries[me].prompt) && (
            <CardDescription>
              {side === me ? "Noch keine Nachricht." : "Der Prompt bleibt bis zum Ablauf der Zeit verdeckt."}
            </CardDescription>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
