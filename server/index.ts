import { WebSocketServer } from "ws";

const server = new WebSocketServer({ host: "127.0.0.1", port: 3001 });

server.on("listening", () => console.log("Listening on ws://127.0.0.1:3001"));
