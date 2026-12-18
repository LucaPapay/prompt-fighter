import { onUnmounted, ref, shallowRef } from "vue";
import type { Command, Draft, ServerMessage, Snapshot } from "../shared/messages";

export function useConnection() {
  const state = shallowRef<Snapshot>();
  const drafts = shallowRef<Partial<Record<Draft["side"], Draft>>>({});
  const live = ref(false);
  const turnSeconds = ref(60);
  const connected = ref(false);
  const error = ref("");
  const offset = ref(0);
  let ws: WebSocket;
  let retry: number;

  function connect() {
    const url = new URL("/ws", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(url);
    ws.onmessage = ({ data }) => {
      const msg: ServerMessage = JSON.parse(data);
      switch (msg.type) {
        case "hello":
          connected.value = true;
          live.value = msg.live;
          turnSeconds.value = msg.turnSeconds;
          break;
        case "draft":
          drafts.value = { ...drafts.value, [msg.side]: msg };
          break;
        case "state":
          if (msg.room.game?.rounds.at(-1)?.turns.at(-1)?.deadline !==
            state.value?.room.game?.rounds.at(-1)?.turns.at(-1)?.deadline) drafts.value = {};
          offset.value = msg.now - Date.now();
          state.value = msg;
          error.value = "";
          break;
        case "closed":
          state.value = undefined;
          error.value = msg.message;
          break;
        case "error":
          error.value = msg.message;
      }
    };
    ws.onclose = () => {
      if (state.value) error.value = "Verbindung unterbrochen. Der Raum wurde geschlossen.";
      state.value = undefined;
      connected.value = false;
      retry = window.setTimeout(connect, 1500);
    };
  }
  connect();
  onUnmounted(() => {
    clearTimeout(retry);
    ws.onclose = null;
    ws.close();
  });

  function send(command: Command) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(command));
  }
  return { state, drafts, live, turnSeconds, connected, error, offset, send };
}
