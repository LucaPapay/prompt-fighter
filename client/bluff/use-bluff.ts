import { useCallback, useEffect, useRef, useState } from "react";
import type { BluffClientMessage, BluffServerMessage, BluffState } from "../../shared/bluff";

type Lobby = Extract<BluffServerMessage, { type: "rooms" }>["rooms"];
const seatKey = "prompt-fighter:bluff-seat";

/** Socket for "Echt KI?". Keeps the seat in sessionStorage so a reload rejoins. */
export function useBluff() {
  const [state, setState] = useState<BluffState>();
  const [rooms, setRooms] = useState<Lobby>([]);
  const [live, setLive] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const socket = useRef<WebSocket>(undefined);

  useEffect(() => {
    let retry: number;
    let ws: WebSocket;
    function connect() {
      const url = new URL("/ws/bluff", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      ws = socket.current = new WebSocket(url);
      ws.onmessage = ({ data }) => {
        const msg: BluffServerMessage = JSON.parse(data);
        switch (msg.type) {
          case "hello": {
            setLive(msg.live);
            const saved = sessionStorage.getItem(seatKey);
            if (saved) ws.send(JSON.stringify({ type: "resume", ...JSON.parse(saved) }));
            setConnected(true);
            break;
          }
          case "rooms":
            setRooms(msg.rooms);
            break;
          case "seat":
            sessionStorage.setItem(seatKey, JSON.stringify({ code: msg.code, token: msg.token }));
            break;
          case "state":
            setOffset(msg.now - Date.now());
            setState(msg.state);
            setError("");
            break;
          case "error":
            setError(msg.message);
            break;
          case "closed":
            sessionStorage.removeItem(seatKey);
            setState(undefined);
            if (msg.message) setError(msg.message);
            break;
        }
      };
      ws.onclose = () => {
        setConnected(false);
        retry = window.setTimeout(connect, 1000);
      };
    }
    connect();
    return () => {
      clearTimeout(retry);
      ws.onclose = null;
      ws.close();
    };
  }, []);

  const send = useCallback((command: BluffClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(command));
  }, []);

  return { state, rooms, live, connected, error, setError, offset, send };
}
