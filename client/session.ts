import type { Command } from "../shared/messages";

type ReturnCommand = Extract<Command, { type: "resume" | "watch" }>;
const seatKey = "prompt-fighter:seat";
const historyKey = "prompt-fighter:history";

// Seats belong to one tab. A separate key lets this browser revisit finished duels.
export function browserKey() {
  let key = localStorage.getItem(historyKey);
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(historyKey, key);
  }
  return key;
}

export function rememberSeat(command?: ReturnCommand) {
  if (command) sessionStorage.setItem(seatKey, JSON.stringify(command));
  else sessionStorage.removeItem(seatKey);
}

export function returnCommand(): ReturnCommand | undefined {
  const params = new URLSearchParams(location.search);
  // A shared link takes precedence over sessionStorage inherited from the opener.
  if (params.has("watch")) return { type: "watch", code: params.get("watch")!.trim().toUpperCase() };
  if (params.has("join")) return;
  const saved = sessionStorage.getItem(seatKey);
  if (saved) return JSON.parse(saved);
}

export function clearInvitation() {
  const url = new URL(location.href);
  if (!url.searchParams.has("join") && !url.searchParams.has("watch")) return;
  url.searchParams.delete("join");
  url.searchParams.delete("watch");
  history.replaceState(history.state, "", url);
}

export function invitation(code: string, mode: "join" | "watch") {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(mode, code);
  return url.href;
}
