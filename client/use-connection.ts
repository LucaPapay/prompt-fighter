import { useCallback, useEffect, useRef, useState } from "react";
import { browserKey, clearInvitation, rememberSeat, returnCommand } from "./session";
import type { ClientMessage, Command, Draft, LobbyRoom, ServerMessage, Snapshot } from "../shared/messages";
import type { RoyaleState } from "../shared/royale";
import type { GameSummary } from "../shared/replay";

type Drafts = Partial<Record<Draft["side"], Draft>>;

const deadlineOf = (snapshot?: Snapshot) => snapshot?.room.game?.rounds.at(-1)?.turns.at(-1)?.deadline;

// The opponent only sends a count. Even the word breaks under the blur are invented here.
const filler = "Merula tini valeo dolina per aluna mirati velum solari te verena lumen. ";
function updateMask(previous: string, length: number) {
  if (length < previous.length) return previous.slice(0, length);
  if (length === previous.length) {
    // Change the silhouette when a replacement keeps the same length.
    const tail = previous.slice(-8);
    return previous.slice(0, -8) + (tail === tail.toUpperCase() ? tail.toLowerCase() : tail.toUpperCase());
  }
  return previous + filler.repeat(Math.ceil(length / filler.length)).slice(previous.length, length);
}

export function useConnection() {
  const [royale, setRoyale] = useState<RoyaleState>();
  const [state, setState] = useState<Snapshot>();
  const [spyText, setSpyText] = useState("");
  const [opponentMask, setOpponentMask] = useState("");
  const [games, setGames] = useState<GameSummary[]>();
  const [replay, setReplay] = useState<Extract<ServerMessage, { type: "replay" }>>();
  const [historyError, setHistoryError] = useState("");
  const [rooms, setRooms] = useState<LobbyRoom[]>([]);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [live, setLive] = useState(false);
  const [turnSeconds, setTurnSeconds] = useState(60);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const socket = useRef<WebSocket>(undefined);
  // The message handler needs the latest snapshot without re-subscribing.
  const latest = useRef<Snapshot>(undefined);

  useEffect(() => {
    let retry: number;
    let ws: WebSocket;

    function clearTyping() {
      setSpyText("");
      setOpponentMask("");
    }

    const apply = (snapshot?: Snapshot) => {
      if (!snapshot) {
        setDrafts({});
        setRooms([]);
        clearTyping();
      }
      latest.current = snapshot;
      setState(snapshot);
    };

    function connect() {
      const url = new URL("/ws", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      ws = socket.current = new WebSocket(url);
      ws.onmessage = ({ data }) => {
        const msg: ServerMessage = JSON.parse(data);
        switch (msg.type) {
          case "hello": {
            setLive(msg.live);
            setTurnSeconds(msg.turnSeconds);
            const command = returnCommand();
            if (command) ws.send(JSON.stringify(command));
            else setConnected(true);
            break;
          }
          case "seat":
            rememberSeat({ type: "resume", code: msg.code, token: msg.token });
            clearInvitation();
            break;
          case "history":
            setGames(msg.games);
            break;
          case "replay":
            setReplay(msg);
            break;
          case "history-error":
            setHistoryError(msg.message);
            break;
          case "rooms":
            setRooms(msg.rooms);
            break;
          case "typing":
            if (msg.deadline === deadlineOf(latest.current)) {
              setOpponentMask((current) => updateMask(current, msg.length));
            }
            break;
          case "spy":
            if (msg.deadline === deadlineOf(latest.current)) setSpyText(msg.text);
            break;
          case "draft":
            setDrafts((current) => ({ ...current, [msg.side]: msg }));
            break;
          case "royale":
            if (msg.me === "viewer") {
              rememberSeat({ type: "watch", code: msg.code });
              clearInvitation();
            }
            setRoyale(msg);
            setConnected(true);
            setOffset(msg.now - Date.now());
            setError("");
            break;
          case "state": {
            if (msg.side === "viewer" && !latest.current) {
              rememberSeat({ type: "watch", code: msg.room.code });
              clearInvitation();
            }
            setConnected(true);
            const changedTurn = deadlineOf(msg) !== deadlineOf(latest.current);
            if (changedTurn) setDrafts({});
            if (changedTurn || msg.room.game?.rounds.at(-1)?.turns.at(-1)?.revealed) clearTyping();
            setOffset(msg.now - Date.now());
            apply(msg);
            setError("");
            break;
          }
          case "closed":
            rememberSeat();
            clearInvitation();
            setConnected(true);
            setRoyale(undefined);
            apply(undefined);
            setError(msg.message);
            break;
          case "error":
            setError(msg.message);
        }
      };
      ws.onclose = () => {
        if (latest.current) setError("Verbindung unterbrochen. Wiedereinstieg läuft …");
        setRooms([]);
        setDrafts({});
        clearTyping();
        setConnected(false);
        retry = window.setTimeout(connect, 1500);
      };
    }
    function reconnect() {
      clearTimeout(retry);
      ws.onclose = null;
      ws.onmessage = null;
      ws.close();
      clearTyping();
      setConnected(false);
      connect();
    }
    connect();
    window.addEventListener("online", reconnect);

    return () => {
      window.removeEventListener("online", reconnect);
      clearTimeout(retry);
      ws.onclose = null;
      ws.onmessage = null;
      ws.close();
    };
  }, []);

  const send = useCallback((command: Command) => {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (command.type === "history") {
      setHistoryError("");
      setReplay(undefined);
      if (command.gameId === undefined) setGames(undefined);
    }
    const message: ClientMessage = command.type === "create" || command.type === "join" || command.type === "history"
      ? { ...command, historyKey: browserKey() } : command;
    ws.send(JSON.stringify(message));
  }, []);

  return { state, royale, rooms, games, replay, historyError, drafts, spyText, opponentMask, live, turnSeconds, connected, error, setError, offset, send };
}
