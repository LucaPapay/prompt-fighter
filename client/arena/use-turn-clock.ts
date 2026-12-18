import { useEffect, useRef, useState } from "react";
import type { Command } from "../../shared/messages";

const autoSubmitLeadMs = 700;

/** Ticks every 200 ms so the turn timer counts down smoothly. */
export function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(clock);
  }, []);
  return now;
}

export function useAutoSubmit(prompt: string, myDeadline: number | undefined, turnDeadline: number | undefined,
  offset: number, send: (command: Command) => void) {
  // When time runs out, send whatever is in the box. The server rejects late prompts,
  // so fire a little early; background tabs can delay timers by up to a second.
  const latest = useRef(prompt);
  latest.current = prompt;
  useEffect(() => {
    if (myDeadline === undefined || turnDeadline === undefined) return;
    const delay = myDeadline - autoSubmitLeadMs - (Date.now() + offset);
    if (delay + autoSubmitLeadMs <= 0) return;
    const timer = setTimeout(() => {
      const text = latest.current.trim();
      if (text) send({ type: "prompt", text, deadline: turnDeadline });
    }, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [myDeadline, turnDeadline, offset, send]);
}
