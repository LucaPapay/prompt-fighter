import { useEffect, useState } from "react";
import { Flag, Trophy } from "lucide-react";
import type { Player, Side, Turn } from "../../shared/game";
import { eCount, rules, wordCount, type Wheel } from "../../shared/wheel";
import { AchievementToast } from "@/components/achievement-toast";
import { QuestTracker, type QuestObjective } from "@/components/quest-tracker";
import { Button } from "@/components/ui/button";

/** How long the bonus result stays up before it parks itself again. */
const resultMs = 5000;

/**
 * The wheel's rule for this turn. It drops in top-center when the wheel lands,
 * parks as a tab on the right edge when closed, and pops out again on its own
 * once the bonus item is decided.
 */
export function ChallengeToast({ wheel, turn, player, me, prompt }: {
  wheel: Wheel;
  turn: Turn;
  player: (side: Side) => Player | undefined;
  /** Own side, for live progress on the challenge. Undefined for viewers. */
  me?: Side;
  prompt: string;
}) {
  const [open, setOpen] = useState(true);
  const [autoClose, setAutoClose] = useState(false);
  // Known once someone wins the item, or once the prompts are revealed without a winner.
  const result = turn.reward ? `${turn.reward.side}:${turn.reward.item}` : turn.revealed ? "none" : undefined;

  useEffect(() => {
    if (!result) return;
    setOpen(true);
    setAutoClose(true);
  }, [result]);

  const name = (side: Side) => player(side)?.name ?? side;
  const title = turn.reward ? `${name(turn.reward.side)} gewinnt ${turn.reward.item}`
    : result ? "Niemand gewinnt das Item"
    : wheel.rule;
  const text = prompt.trim();
  // Live progress from the own draft where the rule has a checkable target.
  const progress: Partial<QuestObjective> = !me || result ? {}
    : wheel.rule === "Punktlandung" ? { current: wordCount(text), target: 20 }
    : wheel.rule === "Wenig E" ? { done: !!text && eCount(text) === 0 }
    : {};
  const objectives: QuestObjective[] = [
    { id: "rule", label: rules[wheel.rule], ...progress, ...(result ? { done: turn.reward?.side === me } : {}) },
    ...(wheel.rule !== "Blitzrunde" && !result ? [{ id: "tie", label: "Bei Gleichstand zählt die erste Abgabe." }] : []),
    { id: "item", label: turn.reward ? `${name(turn.reward.side)} gewinnt ${turn.reward.item}` : result ? "Kein Item vergeben" : "Gewinn: ein Item", done: !!turn.reward },
  ];
  const icon = result ? <Trophy className="size-5" /> : <Flag className="size-5" />;

  return (
    <>
      <AchievementToast open={open} eyebrow={result ? "Bonus" : "Challenge"} title={title} icon={icon}
        duration={autoClose ? resultMs : 0}
        onDismiss={() => { setOpen(false); setAutoClose(false); }}
        className="top-4 right-auto bottom-auto left-1/2 -translate-x-1/2">
        <QuestTracker title="Ziele" objectives={objectives}
          className="mt-2 w-full border-0 bg-transparent p-0 shadow-none" />
      </AchievementToast>
      {!open && (
        <Button variant="outline" className="fixed top-1/3 right-0 z-40 h-auto py-3 [writing-mode:vertical-rl]"
          aria-label={`${title} anzeigen`} onClick={() => setOpen(true)}>
          <Flag />{wheel.rule}
        </Button>
      )}
    </>
  );
}
