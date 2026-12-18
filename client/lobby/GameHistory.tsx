import { useEffect, useState } from "react";
import type { Command, ServerMessage } from "../../shared/messages";
import { type GameSummary, versionAt } from "../../shared/replay";
import { sandboxDocument } from "../../shared/preview";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { WebPreview, WebPreviewBody } from "@/components/ai-elements/web-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function GameHistory({ games, replay, error, send }: {
  games?: GameSummary[];
  replay?: Extract<ServerMessage, { type: "replay" }>;
  error: string;
  send: (command: Command) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [round, setRound] = useState(1);
  const [turn, setTurn] = useState(1);
  const game = games?.find((g) => g.id === selected) ?? games?.[0];
  const gameId = game?.id;

  useEffect(() => {
    if (!open || gameId === undefined) return;
    setRound(1);
    setTurn(1);
    send({ type: "history", gameId });
  }, [open, gameId, send]);

  const turns = replay?.gameId === gameId ? replay?.turns : undefined;
  const inRound = turns?.filter((t) => t.round === round);
  const current = inRound?.find((t) => t.turn === turn);

  return (
    <Dialog open={open} onOpenChange={(value) => {
      setOpen(value);
      if (value) {
        setSelected(undefined);
        send({ type: "history" });
      }
    }}>
      <DialogTrigger asChild><Button variant="outline">Spielverlauf</Button></DialogTrigger>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-[94vw]">
        <DialogHeader>
          <DialogTitle>Spielverlauf</DialogTitle>
          <DialogDescription>Abgeschlossene Duelle aus diesem Browser. Die Vorschauen verwenden die gespeicherten Versionen.</DialogDescription>
        </DialogHeader>
        {error ? <p role="alert">{error}</p> : !games ? <p>Verlauf wird geladen …</p> : !game ? (
          <p>Noch keine abgeschlossenen Duelle.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={String(game.id)} onValueChange={(id) => setSelected(Number(id))}>
                <SelectTrigger aria-label="Duell"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {games.map((g) => <SelectItem key={g.id} value={String(g.id)}>
                    #{g.id} · {new Date(g.startedAt).toLocaleString("de-AT")} · {g.nameA} {g.scoreA} – {g.scoreB} {g.nameB}
                  </SelectItem>)}
                </SelectContent>
              </Select>
              {turns?.filter((t) => t.turn === 1).map((t) => (
                <Button key={t.round} variant={round === t.round ? "default" : "outline"} aria-pressed={round === t.round}
                  onClick={() => { setRound(t.round); setTurn(1); }}>Runde {t.round}</Button>
              ))}
              {inRound?.map((t) => (
                <Button key={t.turn} variant={turn === t.turn ? "default" : "outline"} aria-pressed={turn === t.turn}
                  onClick={() => setTurn(t.turn)}>Zug {t.turn}</Button>
              ))}
            </div>
            {!current ? <p>Duell wird geladen …</p> : (
              <>
                <div className="grid gap-1">
                  <Label>{current.title}</Label>
                  <p>{current.description}</p>
                  {inRound?.map((t) => t.turn <= turn && t.requirement && (
                    <p key={t.turn}><Badge variant="outline">Ab Zug {t.turn}</Badge> {t.requirement}</p>
                  ))}
                  <p><Badge>Rundensieg für {game[`name${current.winner}`]}</Badge> {current.reason}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {(["A", "B"] as const).map((side) => {
                    const prompt = current[`prompt${side}`];
                    const version = versionAt(turns!, current, side);
                    const html = version?.[`html${side}`];
                    return (
                      <section key={side} className="grid min-w-0 grid-rows-[auto_7rem_48vh] gap-2">
                        <Label>{side} · {game[`name${side}`]}
                          {version && <Badge variant="outline">Version aus Zug {version.turn}</Badge>}
                        </Label>
                        <div className="overflow-auto">
                          <Message from="user"><MessageContent><p className="whitespace-pre-wrap wrap-anywhere">{prompt ?? "Keine Abgabe"}</p></MessageContent></Message>
                        </div>
                        {html ? (
                          <WebPreview key={`${game.id}-${round}-${turn}`} data-crit-surface>
                            <WebPreviewBody title={`Vorschau ${side}`} srcDoc={sandboxDocument(html)} referrerPolicy="no-referrer" />
                          </WebPreview>
                        ) : <p>Noch keine Version vorhanden.</p>}
                      </section>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
