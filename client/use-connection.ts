import { useCallback, useEffect, useRef, useState } from "react";
import type { Command, Draft, LobbyRoom, ServerMessage, Snapshot } from "../shared/messages";

type Drafts = Partial<Record<Draft["side"], Draft>>;

const deadlineOf = (snapshot?: Snapshot) => snapshot?.room.game?.rounds.at(-1)?.turns.at(-1)?.deadline;

export function useConnection() {
  const [state, setState] = useState<Snapshot>();
  const [spyText, setSpyText] = useState("");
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

    const apply = (snapshot?: Snapshot) => {
      if (!snapshot) {
        setRooms([]);
        setSpyText("");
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
          case "hello":
            setConnected(true);
            setLive(msg.live);
            setTurnSeconds(msg.turnSeconds);
            break;
          case "rooms":
            setRooms(msg.rooms);
            break;
          case "spy":
            if (msg.deadline === deadlineOf(latest.current)) setSpyText(msg.text);
            break;
          case "draft":
            setDrafts((current) => ({ ...current, [msg.side]: msg }));
            break;
          case "state":
            if (deadlineOf(msg) !== deadlineOf(latest.current)) {
              setDrafts({});
              setSpyText("");
            }
            setOffset(msg.now - Date.now());
            apply(msg);
            setError("");
            break;
          case "closed":
            apply(undefined);
            setError(msg.message);
            break;
          case "error":
            setError(msg.message);
        }
      };
      ws.onclose = () => {
        if (latest.current) setError(latest.current.side === "viewer"
          ? "Verbindung unterbrochen."
          : "Verbindung unterbrochen. Der Raum wurde geschlossen.");
        apply(undefined);
        setConnected(false);
        retry = window.setTimeout(connect, 1500);
      };
    }
    connect();

    return () => {
      clearTimeout(retry);
      ws.onclose = null;
      ws.close();
    };
  }, []);

  const send = useCallback((command: Command) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(command));
  }, []);

  return { state, rooms, drafts, spyText, live, turnSeconds, connected, error, setError, offset, send };
}
