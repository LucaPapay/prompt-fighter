import type { Side, Verdict } from "../../shared/game";
import { Badge } from "@/components/ui/badge";
import { CardDescription, CardTitle } from "@/components/ui/card";

export function JuryFeedback({ result, name }: {
  result: Pick<Verdict, "reason" | "appFeedback" | "promptFeedback">;
  name: (side: Side) => string;
}) {
  return (
    <div className="grid gap-3">
      <p>{result.reason}</p>
      {(result.appFeedback || result.promptFeedback) && (
        <div className="grid grid-cols-2 gap-4">
          {(["A", "B"] as const).map((side) => (
            <section key={side} className="grid content-start gap-2">
              <CardTitle>{side} · {name(side)}</CardTitle>
              {result.appFeedback && <CardDescription><Badge>App</Badge> {result.appFeedback[side]}</CardDescription>}
              {result.promptFeedback && <CardDescription><Badge variant="outline">Prompts</Badge> {result.promptFeedback[side]}</CardDescription>}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
