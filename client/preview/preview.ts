import { affected } from "../../shared/items";
import type { Draft } from "../../shared/messages";
import type { Round, Side, Turn } from "../../shared/game";

/** True while a revealed prompt's agent has not finished its build. */
export function isBuilding(turn: Turn | undefined, side: Side) {
  const entry = turn?.entries[side];
  return !!(turn?.revealed && entry?.prompt && entry.agentReply === undefined);
}

/** The streamed draft for the current turn, if the agent is still building. */
export function currentDraft(turn: Turn | undefined, drafts: Partial<Record<Side, Draft>>, side: Side) {
  const draft = drafts[side];
  return isBuilding(turn, side) && draft?.deadline === turn?.deadline ? draft : undefined;
}

/**
 * Wraps the latest HTML for a side in a CSP document for a sandboxed iframe.
 * Streaming drafts may be half-written, so they get no scripts at all.
 */
export function previewDocument(round: Round | undefined, turn: Turn | undefined, drafts: Partial<Record<Side, Draft>>, side: Side) {
  const partial = currentDraft(turn, drafts, side)?.html;
  const rewound = turn && affected(turn, side, "Zurückspulen") && (!turn.revealed || isBuilding(turn, side));
  const base = rewound ? round?.turns[0] : round?.turns.findLast((t) => t.entries[side].html);
  const html = partial ?? base?.entries[side].html;
  if (!html) return;
  return sandboxDocument(html, !!partial);
}

export function sandboxDocument(html: string, partial = false) {
  const scripts = partial ? "'none'" : "'unsafe-inline'";
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; form-action 'none'; base-uri 'none'">${html}`;
}
