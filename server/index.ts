import { createServer } from "node:http";
import { attachGameServer } from "./socket.ts";
import { attachBluffServer } from "./bluff/socket.ts";

const server = createServer((_, res) => res.writeHead(404).end());
attachGameServer(server);
attachBluffServer(server);
server.listen(3001, "127.0.0.1", () => console.log("Listening on ws://127.0.0.1:3001/ws"));
